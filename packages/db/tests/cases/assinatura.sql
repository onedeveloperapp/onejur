-- The client's signature on the papers OneJur issued (docs/PLANO.md F3; parity CA-049, CA-050, CA-054, CA-072), with
-- two firms: an issued paper waits while the firm has no signature account; connected, OneJur sends it alone where
-- the firm lets it, reserving the envelope before anything leaves and never twice; a try that may have reached the
-- provider leaves it uncertain; the provider's answer is read again, never taken from the webhook; refused never
-- becomes signed and is not sent again alone; signed, its file is kept with its hash and the case advances in the same
-- transaction; the client's page shows their own address; a person sends, cancels and asks again; the stand-in plays
-- the vendor's side; and nothing crosses firms.
select plan(54);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), null, 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909", "email": "maria@exemplo.invalid"}'::jsonb, null, null)
  ->> 'case')::uuid);
select set_config('tests.link', api.client_link_make(tests.id('case_a'))::text, false);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);

-- Each case's paper issued, as the worker issues it (cases/papeis.sql walks how).
update cases.needs set state = 'accepted' where case_id in (tests.id('case_a'), tests.id('case_b'));
select worker.case_advance(tests.id('case_a'));
select worker.case_advance(tests.id('case_b'));
select tests.keep('paper_a', (select id from docs.case_papers where case_id = tests.id('case_a')));
select tests.keep('paper_b', (select id from docs.case_papers where case_id = tests.id('case_b')));
select tests.keep('file_a', (select r.file_id from worker.paper_reserve(tests.id('paper_a'), 4000) r));
select tests.keep('file_b', (select r.file_id from worker.paper_reserve(tests.id('paper_b'), 4000) r));
select worker.file_measured(tests.id('file_a'), repeat('a', 64), 4000, 'application/pdf', 1);
select worker.file_measured(tests.id('file_b'), repeat('b', 64), 4000, 'application/pdf', 1);
select worker.paper_issued(tests.id('paper_a'), tests.id('file_a'), 'ABCDEFGHJKMN', 'Procuração · Caso 1');
select worker.paper_issued(tests.id('paper_b'), tests.id('file_b'), 'ABCDEFGHJKMP', 'Procuração · Caso 1');

-- ---------- No signature account: the paper waits, and the card says so ----------

select is(worker.case_advance(tests.id('case_a')), 0, 'with no signature account nothing is sent');
select results_eq(
  $$ select (f #>> '{facts,papers,to_send}')::int, (f #>> '{facts,papers,account}')::boolean,
            (f #>> '{facts,papers,send_auto}')::boolean
     from worker.case_facts(tests.id('case_a')) f $$,
  $$ values (1, false, true) $$, 'the facts say one paper to send, no account, and OneJur sends alone');
select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select s ->> 'method', s ->> 'mode', (s ->> 'can_connect')::boolean from api.firm_signature_setup() s $$,
  $$ values (null::text, 'auto', true) $$, 'the card reads no account, auto, and that its reader may connect one');
select throws_ok(format('select api.signature_send(%L)', tests.id('paper_a')), '22023', 'no_signature_account',
  'a person cannot send with no account');
select tests.sign_out();

-- ---------- Connected: OneJur sends alone, the envelope reserved first ----------

insert into core.connections (org_id, provider, label, status, connected_at)
values (tests.id('firm_a'), 'signature.simulador', 'Simulador de assinatura', 'connected', now()),
       (tests.id('firm_b'), 'signature.zapsign', 'ZapSign', 'connected', now());
select ok(worker.reconcile_case_advance() >= 2, 'the hourly net asks both cases to advance');
select is(worker.case_advance(tests.id('case_a')), 1, 'which sends the issued paper');
select is(worker.case_advance(tests.id('case_a')), 0, 'once');
select tests.keep('env_1', (select id from docs.signature_envelopes where paper_id = tests.id('paper_a')));
select results_eq(
  $$ select method, state, asked_by is null, signers -> 0 ->> 'name', signers -> 0 ? 'email'
     from docs.signature_envelopes where id = tests.id('env_1') $$,
  $$ values ('simulador', 'reserved', true, 'Maria da Silva Teste', false) $$,
  'reserved by the account''s method, sent by OneJur alone, the signer by name and no contact copied');
select is((select count(*)::int from ops.jobs where kind = 'docs.signature_open' and key = tests.id('env_1')::text), 1,
  'and the worker asked to open it');
select results_eq(
  $$ select t #>> '{signers,0,email}', t #>> '{document,code}', t ->> 'method'
     from worker.signature_target(tests.id('env_1')) t $$,
  $$ values ('maria@exemplo.invalid', 'ABCDEFGHJKMN', 'simulador') $$,
  'the worker reads the contact from the record now, and the version it carries');
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,papers,sending}')::int, 1, 'the facts say it is being sent');

-- ---------- Claim, then send: never twice ----------

select is(worker.signature_attempt(tests.id('env_1')), true, 'the first try marks the attempt');
select is(worker.signature_attempt(tests.id('env_1')), false, 'a later try finds it marked');
select is((select state from docs.signature_envelopes where id = tests.id('env_1')), 'uncertain',
  'and leaves it uncertain: nobody knows whether the provider has it');
select is(worker.signature_opened(tests.id('env_1'), 'sim_qualquerCoisaAqui00', array['x']), 'gone',
  'an uncertain envelope is not opened by a late answer');
select is(worker.case_advance(tests.id('case_a')), 0, 'and OneJur does not send the paper again alone');
select results_eq(
  $$ select (f #>> '{facts,papers,stuck}')::int, (f #>> '{facts,papers,to_send}')::int
     from worker.case_facts(tests.id('case_a')) f $$,
  $$ values (1, 0) $$, 'the facts say it is stuck, for a person');

-- ---------- A person sends again; the stand-in plays the vendor ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('env_2', api.signature_send(tests.id('paper_a')));
select throws_ok(format('select api.signature_send(%L)', tests.id('paper_a')), '22023', 'signature_live',
  'one alive at a time');
select tests.sign_out();
select set_config('app.actor', '', true);
select is((select asked_by from docs.signature_envelopes where id = tests.id('env_2')), tests.id('person_a'),
  'sent by the person who asked');
select set_config('tests.sim_2', worker.simulator_create(tests.id('firm_a'), tests.id('env_2')::text,
  'Procuração · ABCDEFGHJKMN', array['Maria da Silva Teste'], '\x255044462d'::bytea), false);
select ok(current_setting('tests.sim_2') ~ '^sim_[A-Za-z0-9_-]{16,40}$', 'the stand-in keeps it under an id of its own');
select is(worker.signature_attempt(tests.id('env_2')), true, 'attempted');
select is(worker.signature_opened(tests.id('env_2'), current_setting('tests.sim_2'),
  array['http://localhost/simulador/assinatura/' || current_setting('tests.sim_2') || '/1']), 'open',
  'opened at the provider');
select results_eq(
  $$ select state, provider_id = current_setting('tests.sim_2'), signers -> 0 ->> 'sign_url' like 'http://localhost/simulador/%'
     from docs.signature_envelopes where id = tests.id('env_2') $$,
  $$ values ('open', true, true) $$, 'with its id there and the signer''s address');
select is((select count(*)::int from ops.entity_events where entity_id = tests.id('case_a')::text and kind = 'case.signature_sent'),
  1, 'on the case''s timeline');
select results_eq(
  $$ select x ->> 'state', x ->> 'url' like 'http://localhost/simulador/%'
     from jsonb_array_elements(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) -> 'signatures') x $$,
  $$ values ('open', true) $$, 'the client''s page shows the paper to sign with their own address');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,papers,signing}', '1', 'the facts say the client signs');

-- ---------- Read again: pending, then signed with its file and the case's advance ----------

select is(worker.signature_synced(tests.id('env_2'), 'pending', array['']), 'pending', 'still waiting');
select ok((select checked_at is not null from docs.signature_envelopes where id = tests.id('env_2')), 'when it was read is kept');
select is(api.simulator_answer(current_setting('tests.sim_2'), 1, 'sign'), 'signed', 'the client signs at the stand-in');
select is((select count(*)::int from ops.jobs where kind = 'docs.signature_sync' and key = tests.id('env_2')::text), 1,
  'which calls back as a webhook would: the envelope is read again');
select throws_ok(format('select api.simulator_answer(%L, 1, %L)', current_setting('tests.sim_2'), 'refuse'), '22023',
  'simulated_ended', 'an envelope signed there takes no other answer');
select tests.keep('signed_file', (select r.file_id from worker.signature_reserve_signed(tests.id('env_2'), 5000) r));
select throws_ok(format('select worker.signature_signed(%L, %L)', tests.id('env_2'), tests.id('signed_file')), '22023',
  'file_not_stored', 'never signed before its file is measured');
select worker.file_measured(tests.id('signed_file'), repeat('c', 64), 5000, 'application/pdf', 1);
select is(worker.signature_synced(tests.id('env_2'), 'signed', array['2099-01-02T10:00:00Z']), 'signed', 'read signed');
delete from ops.jobs where kind = 'cases.advance' and key = tests.id('case_a')::text;
select is(worker.signature_signed(tests.id('env_2'), tests.id('signed_file')), 'signed', 'kept signed');
select results_eq(
  $$ select state, signed_sha256 = repeat('c', 64), signers -> 0 ->> 'signed_at'
     from docs.signature_envelopes where id = tests.id('env_2') $$,
  $$ values ('signed', true, '2099-01-02T10:00:00Z') $$, 'with the file''s hash and when the client signed');
select is((select count(*)::int from ops.jobs where kind = 'cases.advance' and key = tests.id('case_a')::text), 1,
  'and the case asked to take its next step in the same transaction');
select is((select count(*)::int from ops.audit_events where action = 'docs.paper_signed' and entity_id = tests.id('env_2')::text),
  1, 'in the trail');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,papers,signed}', '1', 'the facts say it is signed');
select is(worker.signature_signed(tests.id('env_2'), tests.id('signed_file')), 'gone', 'and only once');

-- ---------- The firm's card, a person's acts, and the other firm ----------

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select x #>> '{envelope,state}', x #>> '{envelope,signed,sha256}' = repeat('c', 64), x #>> '{envelope,asked_by}' is not null
     from jsonb_array_elements(api.case_papers(tests.id('case_a'))) x $$,
  $$ values ('signed', true, true) $$, 'the card reads the newest request, signed, with its file and who asked');
select throws_ok(format('select api.signature_send(%L)', tests.id('paper_a')), '22023', 'paper_signed',
  'a signed paper is not sent again');
select throws_ok(format('select api.signature_cancel(%L, %L)', tests.id('env_2'), 'Não precisa mais'), '22023',
  'signature_ended', 'nor its request cancelled');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.signature_send(%L)', tests.id('paper_a')), 'P0002', 'paper_not_found',
  'another firm cannot send it');
select throws_ok(format('select api.signature_cancel(%L, %L)', tests.id('env_2'), 'Não é deste escritório'), 'P0002',
  'signature_not_found', 'nor cancel its request');
select is((select count(*)::int from docs.signature_envelopes), 0, 'and its policies show it no envelope of the other');

-- ---------- The other firm: refused at the provider, a person cancels, the paper's cancel ends it ----------

select tests.keep('env_b1', api.signature_send(tests.id('paper_b')));
select tests.sign_out();
select set_config('app.actor', '', true);
select worker.signature_attempt(tests.id('env_b1'));
select worker.signature_opened(tests.id('env_b1'), 'doc-0001-aaaa-bbbb', array['https://zapsign.invalid/1']);
select is(worker.signature_synced(tests.id('env_b1'), 'refused', array['']), 'refused', 'the client refused at ZapSign');
select is(worker.case_advance(tests.id('case_b')), 0, 'a refused request is never sent again alone');
select is(worker.case_facts(tests.id('case_b')) #>> '{facts,papers,ended}', '1', 'it waits for a person');
select tests.sign_in(tests.id('person_b'));
select tests.keep('env_b2', api.signature_send(tests.id('paper_b')));
select tests.sign_out();
select set_config('app.actor', '', true);
select worker.signature_attempt(tests.id('env_b2'));
select worker.signature_opened(tests.id('env_b2'), 'doc-0002-aaaa-bbbb', array['https://zapsign.invalid/2']);
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.signature_cancel(%L, %L)', tests.id('env_b2'), ''), '22023', 'reason_required',
  'cancelling asks why');
select is(api.paper_cancel(tests.id('paper_b'), 'O cliente vai assinar no cartório.'), 'cancelled',
  'the paper cancelled');
select tests.sign_out();
select results_eq(
  $$ select state, cancel_reason from docs.signature_envelopes where id = tests.id('env_b2') $$,
  $$ values ('cancelled', 'O cliente vai assinar no cartório.') $$, 'ends its request still open, with the reason');
select is((select count(*)::int from ops.jobs where kind = 'docs.signature_cancel' and key = tests.id('env_b2')::text), 1,
  'and the provider is told');
select is(worker.signature_provider_told(tests.id('env_b2')), 'told', 'told once');
select is(worker.reconcile_signature_cancel(), 0, 'so the net does not ask again');

select * from finish();
