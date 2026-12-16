-- The simulators of a firm (the user, 2026-12-16), with two firms: an invented firm runs on them (tests.firm) and one
-- made with none runs on the real vendors; only the operator turns them on or off, at aal2, with a note, on the record,
-- and the firm's readings of the DJEN start again; the list and the dossier say it; a firm whose simulators are off
-- connects no simulated number nor the signature platform's stand-in, its simulated number takes no delivery, its old
-- stand-in account is not its signature account, the stand-in's pages answer nothing of it, and an answer of the AI's
-- stand-in is never replayed for it; the worker reads the switch of its work's firm, each person their own firm's.
select plan(36);

select tests.two_firms();
select tests.operator();
with made as (insert into core.firms (name) values ('Escritório Real C') returning id)
select tests.keep('firm_c', id) from made;

insert into core.bar_registrations (user_id, uf, number, kind) values (tests.id('person_b'), 'GO', '54321', 'principal');
select tests.keep('registration_b', (select id from core.bar_registrations where user_id = tests.id('person_b')));
insert into lawsuits.djen_reads (registration_id, org_id, through, next_at)
values (tests.id('registration_b'), tests.id('firm_b'), current_date - 1, now() + interval '6 hours');
select private.enqueue('lawsuits.djen_capture', tests.id('registration_b')::text || ':' || tests.id('firm_b')::text,
  tests.id('firm_b'), '{}'::jsonb, now() + interval '6 hours');
-- Firm B ran on the simulators: a simulated number, the signature platform's stand-in and an envelope there.
insert into msg.numbers (org_id, provider, phone_number_id, display_phone, verified_name)
values (tests.id('firm_b'), 'simulator', 'sim-bbbbbbbb', '5562900000002', 'Simulador B');
insert into core.connections (org_id, provider, label, status, connected_at) values
  (tests.id('firm_a'), 'signature.simulador', 'Simulador de assinatura', 'connected', now()),
  (tests.id('firm_b'), 'signature.simulador', 'Simulador de assinatura', 'connected', now());
create temporary table envelopes (firm text, id text);
insert into envelopes values
  ('a', worker.simulator_create(tests.id('firm_a'), 'ext-a', 'Procuração', array['Ana Exemplo'], '\x25504446'::bytea)),
  ('b', worker.simulator_create(tests.id('firm_b'), 'ext-b', 'Procuração', array['Bruno Exemplo'], '\x25504446'::bytea));
with opened as (
  insert into cases.cases (org_id, number, origin, responsible_id, opened_by)
  values (tests.id('firm_b'), 1, 'hand', tests.id('person_b'), tests.id('person_b')) returning id
), filed as (
  insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
  select tests.id('firm_b'), id, '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed' from opened
  returning id
)
select tests.keep('lawsuit_b', id) from filed;

-- ---------- Where a firm starts ----------

select tests.as_worker();
select ok(worker.firm_stand_ins(tests.id('firm_a')), 'an invented firm runs on its simulators');
select ok(not worker.firm_stand_ins(tests.id('firm_c')), 'a firm made with no switch runs on the real vendors');
select ok(not worker.firm_stand_ins(gen_random_uuid()), 'and no firm at all is never on them');
select tests.sign_out();

-- ---------- Only the operator turns them ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select admin.set_firm_stand_ins(tests.id('firm_b'), false, 'Escritório real em teste') $$,
  '42501', null, 'a person of the firm never turns them');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.set_firm_stand_ins(tests.id('firm_b'), false, 'Escritório real em teste') $$,
  '42501', 'not_operator', 'nor the operator without the second factor');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.set_firm_stand_ins(tests.id('firm_b'), false, 'curta') $$,
  '22023', 'note_invalid', 'a note under eight characters is refused');
select throws_ok($$ select admin.set_firm_stand_ins(gen_random_uuid(), false, 'Escritório real em teste') $$,
  'P0002', 'firm_not_found', 'a firm that does not exist is said so');
select is(admin.set_firm_stand_ins(tests.id('firm_b'), false, 'Escritório real em teste'), 'changed',
  'the operator turns a firm''s simulators off');
select is(admin.set_firm_stand_ins(tests.id('firm_b'), false, 'Escritório real em teste'), 'unchanged',
  'twice is once');
select is((admin.firms('stand_ins', 'Escritório de Teste', 1) ->> 'matching')::int, 1,
  'the list filters the firms on their simulators');
select is((admin.firms('stand_ins', 'Escritório de Teste', 1) -> 'totals' ->> 'stand_ins')::int,
  (admin.firms('stand_ins', 'Escritório de Teste', 1) ->> 'matching')::int, 'and its tile counts what it lists');
select ok((select (r ->> 'stand_ins')::boolean
           from jsonb_array_elements(admin.firms('all', 'Escritório de Teste', 1) -> 'rows') r
           where r ->> 'id' = tests.id('firm_a')::text),
  'each row says it');
select ok(admin.firm_account(tests.id('firm_a')) ->> 'stand_ins_since' is not null, 'the dossier says since when');
select ok(admin.firm_account(tests.id('firm_b')) ->> 'stand_ins_since' is null, 'and that they are off');
select tests.sign_out();

select is((select a.metadata ->> 'note' from ops.audit_events a
           where a.action = 'admin.firm_stand_ins_off' and a.org_id = tests.id('firm_b')),
  'Escritório real em teste', 'on the record, with the note');
select results_eq($$ select through, next_at <= now(), last_code from lawsuits.djen_reads
                     where registration_id = tests.id('registration_b') $$,
  $$ values (null::date, true, null::text) $$, 'the DJEN of the firm is read again from its first days, now');
select ok((select j.run_at <= now() from ops.jobs j where j.kind = 'lawsuits.djen_capture' and j.state = 'queued'
            and j.key = tests.id('registration_b')::text || ':' || tests.id('firm_b')::text),
  'its reading waiting in the queue is due at once');

-- ---------- A firm whose simulators are off ----------

select tests.sign_in(tests.id('person_b'));
select ok(not api.firm_stand_ins(), 'a person reads their firm''s switch off');
select ok(not (api.whatsapp_view() ->> 'stand_ins')::boolean, 'Conexões'' WhatsApp says it');
select ok(not (api.firm_connections_view() ->> 'stand_ins')::boolean, 'and Conexões'' accounts');
select throws_ok($$ select api.whatsapp_connect(null, 'simulator', 'sim-dddddddd', null, '5562900000004', 'Simulador') $$,
  '42501', 'simulator_off', 'the simulator is never connected as its number');
select throws_ok($$ select api.begin_connection('signature.simulador', null, 'Simulador de assinatura') $$,
  '42501', 'simulator_off', 'nor the signature platform''s stand-in as its account');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select ok(api.firm_stand_ins(), 'while another firm''s person reads their own on');
select ok((api.whatsapp_view() ->> 'stand_ins')::boolean, 'with the simulator offered to it');
select isnt(api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador'), null,
  'and connected');
select tests.sign_out();

select is(api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-bbbbbbbb', 'from', '5562999990002', 'contactName', 'Bruno Exemplo',
  'providerMessageId', 'wamid.b1', 'kind', 'text', 'body', 'Oi.', 'timestamp', now()))), 0,
  'a simulated delivery never reaches the number of a firm off its simulators');
select is(api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Ana Exemplo',
  'providerMessageId', 'wamid.a1', 'kind', 'text', 'body', 'Oi.', 'timestamp', now()))), 1,
  'and reaches one of a firm on them');
select is(api.whatsapp_simulator_thread('sim-bbbbbbbb', '5562999990002'), null,
  'the simulated phone answers nothing of a firm off its simulators');
select is(api.simulator_view((select id from envelopes where firm = 'b')), null,
  'nor the signature platform''s stand-in');
select isnt(api.simulator_view((select id from envelopes where firm = 'a')), null, 'which answers a firm on them');
select throws_ok(format($$ select api.simulator_answer(%L, 1, 'sign') $$, (select id from envelopes where firm = 'b')),
  '42501', 'simulator_off', 'and no one signs there for a firm off them');
select is((select count(*)::int from private.signature_account(tests.id('firm_b'))), 0,
  'its stand-in account is not its signature account');
select is((select method from private.signature_account(tests.id('firm_a'))), 'simulador',
  'as it is for a firm on its simulators');

-- ---------- The AI's stand-in ----------

select tests.as_worker();
select tests.keep('fake_b', (worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('7', 64),
  'ai-interactive') ->> 'run_id')::uuid);
select worker.ai_finish(tests.id('fake_b'), 'succeeded', '{"tipo": "rg"}', null, 'fake', 10, 5, 0, 0);
select is(worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('7', 64), 'ai-interactive') ->> 'kind',
  'started', 'the stand-in''s answer is never replayed for a firm off its simulators');
select tests.keep('fake_a', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('8', 64),
  'ai-interactive') ->> 'run_id')::uuid);
select worker.ai_finish(tests.id('fake_a'), 'succeeded', '{"tipo": "rg"}', null, 'fake', 10, 5, 0, 0);
select is(worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('8', 64), 'ai-interactive') ->> 'kind',
  'replayed', 'and is for a firm on them');
select is(worker.course_target(tests.id('lawsuit_b')) ->> 'stand_ins', 'false',
  'the course of a lawsuit is read where its firm stands');
select tests.sign_out();

select * from finish();
