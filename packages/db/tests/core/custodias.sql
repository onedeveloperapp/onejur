-- The two custodies of a lawyer (parity ID-059, ID-060), with two firms: only a sócio or an advogado starts one, for
-- themself, at aal2; the server seals it in its own scheme (a cloud signature for at most 7 days, a court login with
-- the browser's key), for that lawyer alone; only the worker opens one, for a use declared in the same call and kept,
-- a cloud signature's test once per seal and soon after it; a batch's court code is handed once within two minutes;
-- the lawyer, a sócio or who manages ends one at once, as do the system and the lawyer leaving the firm or ceasing to
-- be one of its lawyers; and firm B neither reads nor touches anything of A.
select plan(73);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('lawyer_a2', tests.person('advogado.a2'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a2'), 'advogado');
select tests.keep('lawyer_a3', tests.person('advogada.a3'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a3'), 'advogado');
select tests.keep('desk_a', tests.person('atendimento.a'));
select tests.member(tests.id('firm_a'), tests.id('desk_a'), 'atendimento');

-- Who reaches what: nobody reads the uses or the codes directly; a person never calls the worker's doors; the server
-- seals but never opens.
select is_empty(
  $$ select r || ' ' || t from unnest(array['anon', 'authenticated', 'operator', 'app_server', 'app_worker']) as r
     cross join unnest(array['core.custody_uses', 'custody.batch_codes']) as t
     where has_table_privilege(r, t, 'select, insert, update, delete') $$,
  'no role of the platform reads or writes the uses or the codes directly'
);
select is_empty(
  $$ select r from unnest(array['anon', 'authenticated', 'operator']) as r
     where has_function_privilege(r, 'worker.custody_open(uuid, uuid, text, uuid, uuid, text[])', 'execute')
        or has_function_privilege(r, 'worker.custody_store(uuid, uuid, uuid, text, integer, text, text, text, text, timestamptz)', 'execute')
        or has_function_privilege(r, 'worker.batch_code_take(uuid, uuid, uuid)', 'execute') $$,
  'a person, the operator and anon never call the custodies'' doors'
);
select ok(not has_function_privilege('app_server', 'worker.custody_open(uuid, uuid, text, uuid, uuid, text[])', 'execute')
  and not has_function_privilege('app_server', 'worker.batch_code_take(uuid, uuid, uuid)', 'execute'),
  'the server seals a custody and keeps a code, but only the worker opens or takes them');

-- Starting: a lawyer, for themself, at aal2.
select tests.sign_in(tests.id('lawyer_a'));
select tests.keep('sig_a', (api.begin_custody('cloud_signature', 'psc.simulador', 'Assinatura em nuvem') ->> 'connection_id')::uuid);
select is(api.begin_custody('cloud_signature', 'psc.simulador') ->> 'outcome', 'existing',
  'starting the same custody again reuses its row');
select tests.keep('court_a', (api.begin_custody('court_login', 'court.tjgo.projudi') ->> 'connection_id')::uuid);
select throws_ok($$ select api.begin_custody('cloud_signature', 'court.tjgo.projudi') $$, '22023', 'provider_invalid',
  'a cloud signature is of a PSC');
select throws_ok($$ select api.begin_custody('court_login', 'court.tjgo') $$, '22023', 'provider_invalid',
  'a court login names the court and its system');
select throws_ok($$ select api.begin_custody('certificate', 'psc.simulador') $$, '22023', 'custody_invalid',
  'there are two custodies and no other');
select tests.sign_out();
select is((select count(*)::int from core.connections where owner_id = tests.id('lawyer_a')), 2,
  'the lawyer has their two custodies');
select tests.sign_in(tests.id('desk_a'));
select throws_ok($$ select api.begin_custody('cloud_signature', 'psc.simulador') $$, '42501', 'not_lawyer',
  'a person who is not a lawyer of the firm gives no custody');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a2'), 'aal1');
select throws_ok($$ select api.begin_custody('cloud_signature', 'psc.simulador') $$, '42501', 'no_firm',
  'a session that did not use the second factor gives no custody');
select tests.sign_out();
select is((select metadata ->> 'custody' from ops.audit_events where action = 'custody.started'
  and entity_id = tests.id('sig_a')::text order by id limit 1), 'cloud_signature', 'the start is on the trail');

-- Sealing, by the server, for that lawyer alone and in the custody's own scheme.
select set_config('role', 'app_server', true);
select is(worker.custody_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a2'), 'vault', 1,
  'AAAAAAAAAAAAAAAA', 'c2VsYWRv', 'AAAAAAAAAAAAAAAAAAAAAA==', null, now() + interval '1 day'), 'not_found',
  'the server seals a custody only for the lawyer it is of');
select is(worker.custody_store(tests.id('firm_b'), tests.id('sig_a'), tests.id('lawyer_a'), 'vault', 1,
  'AAAAAAAAAAAAAAAA', 'c2VsYWRv', 'AAAAAAAAAAAAAAAAAAAAAA==', null, now() + interval '1 day'), 'not_found',
  'and never under another firm');
select is(worker.custody_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a'), 'court', 1,
  'AAAAAAAAAAAAAAAA', 'c2VsYWRv', 'AAAAAAAAAAAAAAAAAAAAAA==', 'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=',
  now() + interval '1 day'), 'scheme', 'a cloud signature is sealed with the vault''s keys');
select is(worker.custody_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a'), 'vault', 1,
  'AAAAAAAAAAAAAAAA', 'c2VsYWRv', 'AAAAAAAAAAAAAAAAAAAAAA==', null, now() + interval '8 days'), 'too_long',
  'for at most 7 days');
select is(worker.custody_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a'), 'vault', 1,
  'AAAAAAAAAAAAAAAA', 'c2VsYWRv', 'AAAAAAAAAAAAAAAAAAAAAA==', null, null), 'already_expired',
  'and always with its end');
select is(worker.custody_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a'), 'vault', 1,
  'AAAAAAAAAAAAAAAA', 'c2VsYWRv', 'AAAAAAAAAAAAAAAAAAAAAA==', null, now() + interval '7 days'), 'stored',
  'the server seals the authorization');
select is(worker.custody_store(tests.id('firm_a'), tests.id('court_a'), tests.id('lawyer_a'), 'court', 1,
  'BBBBBBBBBBBBBBBB', 'bG9naW4=', 'BBBBBBBBBBBBBBBBBBBBBA==', null, null), 'scheme',
  'a court login carries the key made for its seal');
select is(worker.custody_store(tests.id('firm_a'), tests.id('court_a'), tests.id('lawyer_a'), 'court', 1,
  'BBBBBBBBBBBBBBBB', 'bG9naW4=', 'BBBBBBBBBBBBBBBBBBBBBA==', 'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=',
  now() + interval '1 day'), 'invalid_expiry', 'and has no end of its own');
select is(worker.custody_store(tests.id('firm_a'), tests.id('court_a'), tests.id('lawyer_a'), 'court', 1,
  'BBBBBBBBBBBBBBBB', 'bG9naW4=', 'BBBBBBBBBBBBBBBBBBBBBA==', 'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', null),
  'stored', 'the server seals the court login');
select tests.sign_out();
select is((select scheme from custody.secrets where connection_id = tests.id('court_a')), 'court',
  'the court login is kept in its own scheme');
select ok(exists (select 1 from ops.jobs where kind = 'core.connection_expire' and key = tests.id('sig_a')::text),
  'the authorization''s end is a kept instant');

-- The general doors never reach a custody.
select set_config('role', 'app_worker', true);
select is(worker.vault_read(tests.id('firm_a'), tests.id('court_a'), 'court.batch') ->> 'code', 'custody',
  'the general read refuses a court login');
select is(worker.vault_rewrap_read(tests.id('firm_a'), tests.id('sig_a')), null, 'the rotation never reads one');

-- Opening, by the worker, for a use declared in the same call.
select is(worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'login.check') ->> 'code', 'invalid_purpose',
  'a cloud signature does not open to test a court login');
select is(worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'filing.package', gen_random_uuid(), null,
  array['nao-e-um-hash']) ->> 'code', 'invalid_documents', 'its files are named by their SHA-256');
select is(worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'filing.package', null, null,
  array[repeat('a', 64)]) ->> 'code', 'invalid_use', 'a package is named');
select is(worker.custody_open(tests.id('firm_a'), tests.id('court_a'), 'filing.batch') ->> 'code', 'invalid_use',
  'and so is a batch');
select is(worker.custody_open(tests.id('firm_b'), tests.id('sig_a'), 'authorization.check', null, null,
  array[repeat('a', 64)]) ->> 'code', 'not_found', 'firm B opens nothing of A');
select tests.sign_out();
select is((select count(*)::int from core.custody_uses), 0, 'a refused use opens and keeps nothing');
delete from ops.mark_log;
select tests.as_worker();
select is(worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'authorization.check', null, null,
  array[repeat('a', 64)]) -> 'envelope' ->> 'iv', 'AAAAAAAAAAAAAAAA', 'the authorization opens to be tested');
select is(worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'authorization.check', null, null,
  array[repeat('a', 64)]) ->> 'code', 'check_used', 'once per seal');
select tests.keep('package', gen_random_uuid());
select tests.keep('use_sign', (worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'filing.package',
  tests.id('package'), null, array[repeat('b', 64), repeat('c', 64)]) ->> 'use_id')::uuid);
select tests.keep('batch', gen_random_uuid());
select is((select x ->> 'scheme' || ' ' || (x -> 'envelope' ->> 'ephemeral_key')
  from (select worker.custody_open(tests.id('firm_a'), tests.id('court_a'), 'filing.batch', tests.id('batch')) as x) y),
  'court EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', 'the court login opens for a batch, with its seal''s key');
select tests.sign_out();
select is((select document_hashes from core.custody_uses where id = tests.id('use_sign')),
  array[repeat('b', 64), repeat('c', 64)], 'each use keeps the files it was declared for');
select is((select count(*)::int from core.custody_uses where org_id = tests.id('firm_a')), 3, 'and every use is kept');
select is((select count(*)::int from ops.audit_events where action = 'custody.opened'
  and org_id = tests.id('firm_a')), 3, 'every opening is on the trail');
select ok((select count(*) from ops.mark_log where org_id = tests.id('firm_a') and topic = 'conexoes') > 0,
  'and moves the firm''s mark conexoes');

-- A test comes soon after the seal: a new seal 16 minutes old is too late.
select set_config('role', 'app_server', true);
select is(worker.custody_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a'), 'vault', 1,
  'CCCCCCCCCCCCCCCC', 'c2VsYWRvMg==', 'CCCCCCCCCCCCCCCCCCCCCA==', null, now() + interval '2 days'), 'replaced',
  'a new authorization replaces the old');
select tests.sign_out();
update custody.secrets set created_at = now() - interval '16 minutes' where connection_id = tests.id('sig_a');
select tests.as_worker();
select is(worker.custody_open(tests.id('firm_a'), tests.id('sig_a'), 'authorization.check', null, null,
  array[repeat('a', 64)]) ->> 'code', 'check_late', 'its test comes within 15 minutes');

-- What came of a use.
select is(worker.custody_finish(tests.id('firm_a'), tests.id('sig_a'), tests.id('use_sign'), true, 2), 'done',
  'a use ends done, with how many files');
select is(worker.custody_finish(tests.id('firm_a'), tests.id('sig_a'), tests.id('use_sign'), false, null, 'psc_refused'),
  'unchanged', 'once');
select is(worker.custody_finish(tests.id('firm_b'), tests.id('sig_a'), tests.id('use_sign'), true), 'not_found',
  'firm B finishes nothing of A');
select throws_ok(format('select worker.custody_finish(%L, %L, %L, false)', tests.id('firm_a'), tests.id('sig_a'),
  tests.id('use_sign')), '22023', 'error_code_invalid', 'a failure says why, as a short code');
select tests.sign_out();

-- Reading: the lawyer their own, the sócios and who manages all; another lawyer and firm B none.
select tests.sign_in(tests.id('lawyer_a'));
select is((select count(*)::int from jsonb_array_elements(api.firm_connections_view() -> 'connections') c
  where (c ->> 'can_end')::boolean and (c ->> 'mine')::boolean), 2, 'the lawyer reads and may end their two custodies');
select ok((select (c ->> 'last_used_at') is not null
  from jsonb_array_elements(api.firm_connections_view() -> 'connections') c
  where c ->> 'id' = tests.id('sig_a')::text), 'with when each was last used');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a2'));
select is(jsonb_array_length(api.firm_connections_view() -> 'connections'), 0, 'another lawyer reads none of them');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from jsonb_array_elements(api.firm_connections_view() -> 'connections') c
  where (c ->> 'can_end')::boolean), 2, 'who manages reads them and may end them');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.firm_connections_view() -> 'connections'), 0, 'firm B reads none of A''s custodies');
select throws_ok(format('select api.end_custody(%L)', tests.id('court_a')), 'P0002', 'not_found',
  'and ends none of them');
select tests.sign_out();

-- The court's code of a batch: kept by the server for that lawyer's login, taken once by the worker, gone in two minutes.
select set_config('role', 'app_server', true);
select is(worker.batch_code_store(tests.id('firm_a'), tests.id('sig_a'), tests.id('lawyer_a'), tests.id('batch'), 1,
  'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', 'DDDDDDDDDDDDDDDD', 'Y29kaWdv', 'DDDDDDDDDDDDDDDDDDDDDA=='),
  'not_court_login', 'a code goes with a court login');
select is(worker.batch_code_store(tests.id('firm_a'), tests.id('court_a'), tests.id('lawyer_a2'), tests.id('batch'), 1,
  'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', 'DDDDDDDDDDDDDDDD', 'Y29kaWdv', 'DDDDDDDDDDDDDDDDDDDDDA=='),
  'not_found', 'typed by the lawyer of that login');
select is(worker.batch_code_store(tests.id('firm_a'), tests.id('court_a'), tests.id('lawyer_a'), tests.id('batch'), 1,
  'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', 'DDDDDDDDDDDDDDDD', 'Y29kaWdv', 'DDDDDDDDDDDDDDDDDDDDDA=='),
  'stored', 'the server keeps the batch''s code');
select tests.sign_out();
select ok((select expires_at <= now() + interval '2 minutes' from custody.batch_codes where batch_id = tests.id('batch'))
  and exists (select 1 from ops.jobs where kind = 'custody.code_expire' and key = tests.id('batch')::text),
  'for two minutes, with its end kept');
select tests.as_worker();
select is(worker.batch_code_take(tests.id('firm_b'), tests.id('court_a'), tests.id('batch')), null,
  'firm B takes nothing');
select is(worker.batch_code_take(tests.id('firm_a'), tests.id('court_a'), tests.id('batch')) ->> 'ciphertext',
  'Y29kaWdv', 'the worker takes the code');
select is(worker.batch_code_take(tests.id('firm_a'), tests.id('court_a'), tests.id('batch')), null, 'once');
select tests.sign_out();
insert into custody.batch_codes (batch_id, org_id, connection_id, key_version, ephemeral_key, iv, ciphertext, auth_tag,
  created_at, expires_at)
values (tests.keep('old_batch', gen_random_uuid()), tests.id('firm_a'), tests.id('court_a'), 1,
  'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', 'DDDDDDDDDDDDDDDD', 'Y29kaWdv', 'DDDDDDDDDDDDDDDDDDDDDA==',
  now() - interval '3 minutes', now() - interval '1 minute');
select is(worker.reconcile_custody_code_expire(), 1, 'a code past its two minutes is due');
select tests.as_worker();
select is(worker.batch_code_expire(tests.id('old_batch')), 'expired', 'and discarded');
select tests.sign_out();

-- Ending: the lawyer, a sócio or who manages; the system; the lawyer leaving or ceasing to be one.
select tests.sign_in(tests.id('lawyer_a2'));
select throws_ok(format('select api.end_custody(%L)', tests.id('sig_a')), 'P0002', 'not_found',
  'another lawyer ends none of them');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is(api.end_custody(tests.id('sig_a')), 'ended', 'the lawyer ends their authorization at once');
select is(api.end_custody(tests.id('sig_a')), 'unchanged', 'ending again changes nothing');
select tests.sign_out();
select ok(not exists (select 1 from custody.secrets where connection_id = tests.id('sig_a'))
  and (select status = 'disconnected' and last_error is null from core.connections where id = tests.id('sig_a')),
  'its seal is gone, and it reads as ended by the lawyer');
select is((select count(*)::int from msg.notifications where user_id = tests.id('lawyer_a')), 0,
  'the lawyer who ended it is not told about it');
insert into custody.batch_codes (batch_id, org_id, connection_id, key_version, ephemeral_key, iv, ciphertext, auth_tag)
values (gen_random_uuid(), tests.id('firm_a'), tests.id('court_a'), 1,
  'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', 'DDDDDDDDDDDDDDDD', 'Y29kaWdv', 'DDDDDDDDDDDDDDDDDDDDDA==');
select tests.sign_in(tests.id('person_a'));
select is(api.end_custody(tests.id('court_a')), 'ended', 'who manages the firm ends a lawyer''s court login');
select tests.sign_out();
select ok(not exists (select 1 from custody.batch_codes where connection_id = tests.id('court_a'))
  and (select last_error = 'by_firm' from core.connections where id = tests.id('court_a')),
  'with any code waiting for a batch, and it reads as ended by the firm');
select is((select message_key from msg.notifications where user_id = tests.id('lawyer_a')), 'identidade.custody_ended',
  'the lawyer is told on the bell');
select tests.as_worker();
select is(worker.custody_open(tests.id('firm_a'), tests.id('court_a'), 'login.check') ->> 'code', 'disconnected',
  'an ended custody opens no more');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a2'));
select tests.keep('court_a2', (api.begin_custody('court_login', 'court.tjrj.eproc') ->> 'connection_id')::uuid);
select tests.sign_out();
select set_config('role', 'app_server', true);
select worker.custody_store(tests.id('firm_a'), tests.id('court_a2'), tests.id('lawyer_a2'), 'court', 1,
  'BBBBBBBBBBBBBBBB', 'bG9naW4=', 'BBBBBBBBBBBBBBBBBBBBBA==', 'EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE=', null);
select throws_ok(format('select worker.custody_end(%L, %L, %L)', tests.id('firm_a'), tests.id('court_a2'), 'cansado'),
  '22023', 'reason_invalid', 'the system ends a custody for a reason it names');
select is(worker.custody_end(tests.id('firm_a'), tests.id('court_a2'), 'court_refused'), 'ended',
  'the court''s refusal ends the login');
select tests.sign_out();
select is((select actor_type || ' ' || (metadata ->> 'reason') from ops.audit_events where action = 'custody.ended'
  and entity_id = tests.id('court_a2')::text), 'system court_refused', 'on the trail as the system''s');

select tests.sign_in(tests.id('lawyer_a3'));
select tests.keep('sig_a3', (api.begin_custody('cloud_signature', 'psc.simulador') ->> 'connection_id')::uuid);
select tests.keep('court_a3', (api.begin_custody('court_login', 'court.tjsp.eproc') ->> 'connection_id')::uuid);
select tests.sign_out();
update core.memberships set firm_function = 'controladoria' where user_id = tests.id('lawyer_a3');
select is((select count(*)::int from core.connections where owner_id = tests.id('lawyer_a3')
  and status = 'disconnected' and last_error = 'not_lawyer'), 2, 'who stops being a lawyer of the firm ends them all');
update core.memberships set firm_function = 'advogado' where user_id = tests.id('lawyer_a3');
select tests.sign_in(tests.id('lawyer_a3'));
select api.begin_custody('cloud_signature', 'psc.simulador');
select tests.sign_out();
delete from core.memberships where user_id = tests.id('lawyer_a3');
select is((select last_error from core.connections where id = tests.id('sig_a3')), 'left_firm',
  'and so does who leaves the firm');
select is((select count(*)::int from msg.notifications where user_id = tests.id('lawyer_a3')
  and source_key like 'custody_ended:' || tests.id('sig_a3')::text || '%' and created_at > now() - interval '1 second'
  and (params ->> 'reason') = 'left_firm'), 0, 'whose bell is no longer the firm''s');

select * from finish();
