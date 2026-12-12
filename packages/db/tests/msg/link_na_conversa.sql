-- The client's link written by OneJur on the WhatsApp (docs/PLANO.md F4; parity AT-047), with two firms: an adult of a
-- case in formation who never had a link is owed one once they write (inside the 24 hours), and their message wakes
-- it; it is written once, with its address, as OneJur's message, and kept as sent on the WhatsApp; never while a person
-- holds the conversation, after SAIR, or for a case past its formation; the firm's decision says whether it goes alone.
select plan(9);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
update core.people set phone = '62999990001' where id = tests.id('maria');

select is((select count(*)::int from private.links_owed(tests.id('case_a'))), 0,
  'nothing is owed before the client writes: no conversation inside the 24 hours');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
update msg.conversations set person_id = tests.id('maria');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2', 'kind', 'text', 'body', 'Como faço?')));
select is((select count(*)::int from ops.jobs where kind = 'msg.client_link' and key = tests.id('case_a')::text), 1,
  'the client''s message wakes the link owed');
select is(worker.client_link_target(tests.id('case_a')) ->> 'mode', 'auto', 'the firm lets OneJur send it alone');
select is(worker.client_link_write(tests.id('case_a'), jsonb_build_array(jsonb_build_object(
  'party_id', (select id from cases.parties where case_id = tests.id('case_a')), 'body', 'Envie pelo link:')),
  'https://onejur.exemplo'), 1, 'it is written');
select ok((select body like 'Envie pelo link: https://onejur.exemplo/c/%' and author = 'onejur' from msg.messages
           where direction = 'out' order by created_at desc limit 1), 'as OneJur''s message, with its address');
select is((select sent_how from cases.client_link_state where case_id = tests.id('case_a')), 'whatsapp',
  'kept as sent on the WhatsApp');
select is((select count(*)::int from private.links_owed(tests.id('case_a'))), 0, 'and never a second one');

delete from cases.client_link_state where case_id = tests.id('case_a');
update msg.conversations set holder = 'person', held_by = tests.id('person_a');
select is((select count(*)::int from private.links_owed(tests.id('case_a'))), 0, 'never while a person holds the conversation');
update msg.conversations set holder = 'onejur', held_by = null;
update cases.cases set stage = 'drafting' where id = tests.id('case_a');
select is((select count(*)::int from private.links_owed(tests.id('case_a'))), 0, 'nor for a case past its formation');

select * from finish();
