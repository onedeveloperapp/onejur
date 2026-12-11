-- The firm's accounts at its vendors and the vault (parity ID-045, ID-058), with two firms: who manages a firm starts
-- and ends its accounts at aal2; the server seals a token already sealed outside the database, reads it for a declared
-- purpose and reports how a call went; nobody reads the table of seals, not even the server or the worker; a validity
-- discards the token at its instant; a newer key reseals what an older one sealed, never a lawyer's custody; a key
-- that left discards what only it opened; and firm B neither reads nor touches anything of A.
select plan(72);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('lawyer_a2', tests.person('advogado.a2'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a2'), 'advogado');

-- No role of the platform enters the schema of the seals, nor reads its table or the connections directly.
select is_empty(
  $$ select r from unnest(array['anon', 'authenticated', 'operator', 'app_server', 'app_worker']) as r
     where has_schema_privilege(r, 'custody', 'usage') $$,
  'no role of the platform has usage on the schema custody'
);
select is_empty(
  $$ select r || ' ' || t from unnest(array['anon', 'authenticated', 'operator', 'app_server', 'app_worker']) as r
     cross join unnest(array['core.connections', 'custody.secrets']) as t
     where has_table_privilege(r, t, 'select, insert, update, delete') $$,
  'no role of the platform reads or writes the connections or the seals directly'
);
select is_empty(
  $$ select r from unnest(array['anon', 'authenticated', 'operator']) as r
     where has_function_privilege(r, 'worker.vault_read(uuid, uuid, text)', 'execute')
        or has_function_privilege(r, 'worker.vault_store(uuid, uuid, integer, text, text, text, timestamptz, jsonb)', 'execute') $$,
  'a person, the operator and anon never call the vault''s doors'
);
select ok(not has_function_privilege('app_server', 'worker.vault_rewrap_read(uuid, uuid)', 'execute'),
  'the rotation''s read is the worker''s alone');

-- Starting: who manages the firm, at aal2, never a lawyer's custody provider.
delete from ops.mark_log;
select tests.sign_in(tests.id('person_a'));
select tests.keep('conn_a', (api.begin_connection('simulador', 'conta-1', '  Conta   de teste ') ->> 'connection_id')::uuid);
select is((select api.begin_connection('simulador', 'conta-1') ->> 'outcome'), 'existing',
  'starting the same account again reuses its row');
select is((select count(*)::int from jsonb_array_elements(api.firm_connections_view() -> 'connections')), 1,
  'and the firm has one account, not two');
select is((select api.firm_connections_view() -> 'connections' -> 0 ->> 'label'), 'Conta de teste',
  'the label keeps its spaces tidied, and a start again with no label keeps it');
select is((select api.firm_connections_view() -> 'connections' -> 0 ->> 'status'), 'pending',
  'an account started and not sealed is pending');
select is((select (api.firm_connections_view() ->> 'manages')::boolean), true, 'who manages the firm may connect');
select throws_ok($$ select api.begin_connection('psc.birdid') $$, '22023', 'provider_invalid',
  'a cloud certificate''s provider is a lawyer''s custody, never started here');
select throws_ok($$ select api.begin_connection('court.tjgo') $$, '22023', 'provider_invalid',
  'nor a court''s login');
select throws_ok($$ select api.begin_connection('Simulador!') $$, '22023', 'provider_invalid',
  'a provider is a short slug');
select tests.sign_out();
select is((select count(*)::int from ops.mark_log where org_id = tests.id('firm_a') and topic = 'conexoes') > 0, true,
  'starting an account moves the firm''s mark conexoes');
select is((select metadata from ops.audit_events where action = 'core.connection_started'
  and entity_id = tests.id('conn_a')::text order by id limit 1),
  '{"again": false, "provider": "simulador", "external_id": "conta-1"}'::jsonb,
  'the start is on the firm''s trail with the provider and the account, never a token');

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.begin_connection('simulador') $$, '42501', 'not_allowed',
  'a lawyer who does not manage the firm does not connect its accounts');
select is((select jsonb_array_length(api.firm_connections_view() -> 'connections')), 0,
  'and reads none of the firm''s vendor accounts');
select is((select (api.firm_connections_view() ->> 'manages')::boolean), false, 'and is told they do not manage them');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.begin_connection('simulador') $$, '42501', 'no_firm',
  'a session that did not use the second factor connects nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select jsonb_array_length(api.firm_connections_view() -> 'connections')), 0,
  'firm B reads none of A''s accounts');
select throws_ok(format('select api.disconnect_connection(%L)', tests.id('conn_a')), 'P0002', 'not_found',
  'and ends none of them: another firm''s account is not found');
select tests.sign_out();

-- The details beside a token never hold a credential's name, at any depth, however it is spelled.
select throws_ok(format($$ update core.connections set metadata = '{"conta": {"pinCode": "1"}}' where id = %L $$,
  tests.id('conn_a')), '22023', 'credential_field', 'a credential''s name in the details is refused by the table itself');
select ok(private.is_credential_name('client_secret') is false and private.is_credential_name('shipping') is false
  and private.is_credential_name('certidao') is false, 'a vendor''s secret, shipping and certidão are no credentials');
select ok(private.is_credential_name('senha') and private.is_credential_name('totpSeed')
  and private.is_credential_name('chave_privada') and private.is_credential_name('semente'),
  'a password, a seed, a private key are');

-- Sealing, by the server: the envelope arrives sealed; B's firm with A's connection finds nothing.
select set_config('role', 'app_server', true);
select is(worker.vault_store(tests.id('firm_a'), tests.id('conn_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA==', null, '{"numero": "+55 62 0000-0000"}'), 'stored', 'the server seals the token');
select is(worker.vault_store(tests.id('firm_a'), tests.id('conn_a'), 1, 'BBBBBBBBBBBBBBBB', 'c2VsYWRvMg==',
  'BBBBBBBBBBBBBBBBBBBBBA=='), 'replaced', 'sealing again replaces it');
select is(worker.vault_store(tests.id('firm_b'), tests.id('conn_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA=='), 'not_found', 'another firm''s id with A''s connection seals nothing');
select is(worker.vault_store(tests.id('firm_a'), tests.id('conn_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA==', null, '{"senha": "x"}'), 'invalid_metadata', 'details with a credential are refused');
select throws_ok('select count(*) from custody.secrets', '42501', null, 'the server cannot read the seals');
select tests.sign_out();
select is((select status from core.connections where id = tests.id('conn_a')), 'connected', 'the account is connected');
select is((select metadata ->> 'numero' from core.connections where id = tests.id('conn_a')), '+55 62 0000-0000',
  'with the details the vendor gave');

-- Reading, by the server or the worker, for a declared purpose; each read on the trail.
select set_config('role', 'app_worker', true);
select throws_ok(format('select worker.vault_read(%L, %L, %L)', tests.id('firm_a'), tests.id('conn_a'), 'X'), '22023',
  'purpose_invalid', 'a read with no purpose, or one that is no short code, is refused');
select is((select worker.vault_read(tests.id('firm_a'), tests.id('conn_a'), 'simulador.send') -> 'envelope'),
  '{"iv": "BBBBBBBBBBBBBBBB", "tag": "BBBBBBBBBBBBBBBBBBBBBA==", "ciphertext": "c2VsYWRvMg==", "key_version": 1}'::jsonb,
  'the read hands the latest seal for the key to open');
select is((select worker.vault_read(tests.id('firm_b'), tests.id('conn_a'), 'simulador.send') ->> 'code'), 'not_found',
  'another firm reads nothing of A by A''s id');
select throws_ok('select count(*) from core.connections', '42501', null, 'the worker cannot read the connections');
select tests.sign_out();
select is((select metadata from ops.audit_events where action = 'core.vault_read'
  and entity_id = tests.id('conn_a')::text order by id desc limit 1),
  '{"purpose": "simulador.send", "provider": "simulador"}'::jsonb, 'the read is on the firm''s trail with its purpose');
select isnt((select last_used_at from core.connections where id = tests.id('conn_a')), null, 'and the account was used');

-- Reporting: a failure is a short code, recorded once; a success brings it back.
select set_config('role', 'app_worker', true);
select is(worker.vault_report(tests.id('firm_a'), tests.id('conn_a'), false, 'token_revoked'), 'error',
  'a failure moves the account to error');
select is(worker.vault_report(tests.id('firm_a'), tests.id('conn_a'), false, 'token_revoked'), 'error',
  'the same failure again');
select throws_ok(format('select worker.vault_report(%L, %L, false, %L)', tests.id('firm_a'), tests.id('conn_a'),
  'The vendor said: bad token'), '22023', 'error_code_invalid', 'a failure is a code, never the vendor''s message');
select is(worker.vault_report(tests.id('firm_a'), tests.id('conn_a'), true), 'connected', 'a success brings it back');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'core.connection_failed'
  and entity_id = tests.id('conn_a')::text), 1, 'the same failure is recorded once');
select is((select count(*)::int from ops.audit_events where action = 'core.connection_recovered'
  and entity_id = tests.id('conn_a')::text), 1, 'and the recovery once');

-- A lawyer's custody (ID-059, ID-060) is a connection of that lawyer: read by them, the sócios and who manages; never
-- read nor sealed by the general doors, never resealed, never ended by the account's door.
insert into core.connections (org_id, provider, external_id, label, status, custody, owner_id, connected_at)
values (tests.id('firm_a'), 'psc.simulador', null, 'Assinatura em nuvem', 'connected', 'cloud_signature',
  tests.id('lawyer_a'), now())
returning tests.keep('custody_a', id);
insert into custody.secrets (connection_id, org_id, key_version, iv, ciphertext, auth_tag)
values (tests.id('custody_a'), tests.id('firm_a'), 1, 'CCCCCCCCCCCCCCCC', 'Y3VzdG9kaWE=', 'CCCCCCCCCCCCCCCCCCCCCA==');
select set_config('role', 'app_worker', true);
select is((select worker.vault_read(tests.id('firm_a'), tests.id('custody_a'), 'simulador.send') ->> 'code'), 'custody',
  'the general read refuses a custody');
select is(worker.vault_store(tests.id('firm_a'), tests.id('custody_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA=='), 'custody', 'and so does the general seal');
select is(worker.vault_rewrap_read(tests.id('firm_a'), tests.id('custody_a')), null, 'the rotation never reads it');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is((select api.firm_connections_view() -> 'connections' -> 0 ->> 'custody'), 'cloud_signature',
  'the lawyer reads their own custody');
select is((select (api.firm_connections_view() -> 'connections' -> 0 ->> 'mine')::boolean), true, 'as theirs');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a2'));
select is((select jsonb_array_length(api.firm_connections_view() -> 'connections')), 0,
  'a colleague who is no sócio and does not manage reads nothing of it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select jsonb_array_length(api.firm_connections_view() -> 'connections')), 2,
  'who manages reads the account and the custody');
select throws_ok(format('select api.disconnect_connection(%L)', tests.id('custody_a')), 'P0002', 'not_found',
  'a custody ends by its own door, not the account''s');
select tests.sign_out();

-- A validity is a kept instant: the read that meets it, or the job at it, discards the token.
select set_config('role', 'app_server', true);
select is(worker.vault_store(tests.id('firm_a'), tests.id('conn_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA==', now() + interval '1 hour'), 'replaced', 'a token sealed with a validity');
select tests.sign_out();
select is((select run_at from ops.jobs where kind = 'core.connection_expire' and key = tests.id('conn_a')::text),
  now() + interval '1 hour', 'its end is enqueued at its instant');
select set_config('role', 'app_worker', true);
select is(worker.connection_expire(tests.id('conn_a')), 'not_due', 'early, the job waits for it again');
select tests.sign_out();
update core.connections set expires_at = now() - interval '1 second' where id = tests.id('conn_a');
select set_config('role', 'app_worker', true);
select is((select worker.vault_read(tests.id('firm_a'), tests.id('conn_a'), 'simulador.send') ->> 'code'), 'expired',
  'a read past the validity gets nothing');
select tests.sign_out();
select is((select status from core.connections where id = tests.id('conn_a')), 'expired', 'the account expired');
select is((select count(*)::int from custody.secrets where connection_id = tests.id('conn_a')), 0,
  'and its token was discarded');
select set_config('role', 'app_server', true);
select is(worker.vault_store(tests.id('firm_a'), tests.id('conn_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA=='), 'expired', 'an expired account is not brought back by the server');
select tests.sign_out();

-- Starting again brings it back to pending; then a rotation reseals it under the newer key.
select tests.sign_in(tests.id('person_a'));
select is((select api.begin_connection('simulador', 'conta-1') ->> 'outcome'), 'existing', 'a person starts it again');
select tests.sign_out();
select set_config('role', 'app_server', true);
select is(worker.vault_store(tests.id('firm_a'), tests.id('conn_a'), 1, 'AAAAAAAAAAAAAAAA', 'c2VsYWRv',
  'AAAAAAAAAAAAAAAAAAAAAA=='), 'stored', 'and the server seals it under key 1');
select tests.sign_out();
select set_config('role', 'app_worker', true);
select is(worker.vault_key_seen(2), 1, 'a worker that holds key 2 enqueues the rotation');
select results_eq(format('select connection_id from worker.vault_rewrap_pending(2, 10)'),
  format('values (%L::uuid)', tests.id('conn_a')), 'only the account is pending, never the custody');
select throws_ok(format($$ select worker.vault_rewrap(%L, %L, 2, 2, 'AAAAAAAAAAAAAAAA', 'bm92bw==',
  'AAAAAAAAAAAAAAAAAAAAAA==') $$, tests.id('firm_a'), tests.id('conn_a')), '22023', 'key_version_invalid',
  'a reseal goes only to a newer key');
select is(worker.vault_rewrap(tests.id('firm_a'), tests.id('conn_a'), 1, 2, 'DDDDDDDDDDDDDDDD', 'bm92bw==',
  'DDDDDDDDDDDDDDDDDDDDDA=='), true, 'the token is resealed under key 2');
select is(worker.vault_rewrap(tests.id('firm_a'), tests.id('conn_a'), 1, 2, 'DDDDDDDDDDDDDDDD', 'bm92bw==',
  'DDDDDDDDDDDDDDDDDDDDDA=='), false, 'a seal that is no longer the one read is left as it is');
select is(worker.vault_key_seen(2), 0, 'and nothing waits under an older key');
select tests.sign_out();

-- A key that left takes its tokens: the seal is discarded and the account says so.
select set_config('role', 'app_worker', true);
select is(worker.vault_discard(tests.id('firm_a'), tests.id('conn_a'), 'key_lost'), 'discarded', 'the seal is discarded');
select is((select worker.vault_read(tests.id('firm_a'), tests.id('conn_a'), 'simulador.send') ->> 'code'), 'no_secret',
  'and nothing is read');
select tests.sign_out();
select results_eq(format('select status, last_error from core.connections where id = %L', tests.id('conn_a')),
  $$ values ('error'::text, 'key_lost'::text) $$, 'the account shows the lost key, for the firm to connect it again');

-- Ending: the token goes at once; once more changes nothing; the account is on the trail.
select tests.sign_in(tests.id('person_a'));
select is(api.disconnect_connection(tests.id('conn_a')), 'disconnected', 'who manages ends the account');
select is(api.disconnect_connection(tests.id('conn_a')), 'unchanged', 'ending it again changes nothing');
select tests.sign_out();
select is((select count(*)::int from custody.secrets where connection_id = tests.id('conn_a')), 0, 'no seal is left');
select is((select count(*)::int from custody.secrets where connection_id = tests.id('custody_a')), 1,
  'and the lawyer''s custody was not touched');

select * from finish();
