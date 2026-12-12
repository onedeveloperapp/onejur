-- The signing links written by OneJur on the WhatsApp (docs/PLANO.md F4; parity AT-041), with two firms: an open
-- envelope's address is owed to its signer once they write (inside the 24 hours); the envelope opening wakes it; it
-- is written once, as OneJur's message carrying the address, and kept as told; never while a person holds the
-- conversation nor after SAIR.
select plan(7);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
select tests.keep('party', (select id from cases.parties where case_id = tests.id('case_a')));
update core.people set phone = '62999990001' where id = tests.id('maria');
update cases.needs set state = 'accepted' where case_id = tests.id('case_a');
select worker.case_advance(tests.id('case_a'));
select tests.keep('paper_a', (select id from docs.case_papers where case_id = tests.id('case_a')));
select tests.keep('file_a', (select r.file_id from worker.paper_reserve(tests.id('paper_a'), 4000) r));
select worker.file_measured(tests.id('file_a'), repeat('a', 64), 4000, 'application/pdf', 1);
select worker.paper_issued(tests.id('paper_a'), tests.id('file_a'), 'ABCDEFGHJKMN', 'Procuração · Caso 1');
insert into docs.signature_envelopes (org_id, case_id, paper_id, document_id, method, provider_id, state, signers)
select tests.id('firm_a'), tests.id('case_a'), p.id, p.document_id, 'simulador', 'sim_teste', 'open',
       jsonb_build_array(jsonb_build_object('party_id', tests.id('party'), 'sign_url', 'https://assinar.exemplo.test/1'))
from docs.case_papers p where p.id = tests.id('paper_a');

select is((select count(*)::int from private.signature_links_owed(tests.id('case_a'))), 0,
  'nothing is owed before the signer writes');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
update msg.conversations set person_id = tests.id('maria');
select results_eq($$ select kind, url from private.signature_links_owed(tests.id('case_a')) $$,
  $$ values ('power_of_attorney', 'https://assinar.exemplo.test/1') $$, 'once they write, the address is owed');
select is(worker.signature_link_write(tests.id('case_a'), jsonb_build_array(jsonb_build_object(
  'envelope_id', (select id from docs.signature_envelopes), 'party_id', tests.id('party'),
  'body', 'Já pode assinar a procuração do seu caso por este link: https://assinar.exemplo.test/1'))), 1, 'it is written');
select ok((select author = 'onejur' and body like '%https://assinar.exemplo.test/1' from msg.messages
           where direction = 'out' order by created_at desc limit 1), 'as OneJur''s message, carrying the address');
select is((select count(*)::int from private.signature_links_owed(tests.id('case_a'))), 0, 'and once');
delete from msg.signature_tells;
update msg.conversations set holder = 'person', held_by = tests.id('person_a');
select is((select count(*)::int from private.signature_links_owed(tests.id('case_a'))), 0,
  'never while a person holds the conversation');
update msg.conversations set holder = 'onejur', held_by = null;
insert into msg.stops (org_id, wa_id, source) values (tests.id('firm_a'), '5562999990001', 'keyword');
select is((select count(*)::int from private.signature_links_owed(tests.id('case_a'))), 0, 'nor after SAIR');

select * from finish();
