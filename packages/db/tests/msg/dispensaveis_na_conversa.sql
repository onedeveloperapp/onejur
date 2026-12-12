-- The documents the client may not have, on the WhatsApp (docs/PLANO.md F4; parity CA-037, AT-040), with two firms:
-- asked after the essential ones; "não tenho" to one of them lets the case go on without it, as on the link, and the
-- next is asked; the same words never dispense an essential one, nor a document nobody asked; nothing crosses firms.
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
update cases.cases set stage = 'documents' where id = tests.id('case_a');
delete from cases.needs where case_id = tests.id('case_a') and not essential;
insert into cases.needs (org_id, case_id, key, kind, name, essential)
values (tests.id('firm_a'), tests.id('case_a'), 'gastos', 'other', 'Comprovante de gastos', false);
select tests.keep('optional', (select id from cases.needs where case_id = tests.id('case_a') and key = 'gastos'));
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
select tests.keep('conv', (select id from msg.conversations));
update msg.conversations set person_id = tests.id('maria');

select is((select bool_and(essential) from (select essential from private.papers_owed(tests.id('conv'))
          order by essential desc limit (select count(*) from cases.needs where case_id = tests.id('case_a') and essential)) e),
  true, 'the essential ones are asked first');
select tests.keep('essential', (select need_id from private.papers_owed(tests.id('conv')) limit 1));
select worker.paper_ask_write(tests.id('conv'), 'Agora me mande o documento.', tests.id('essential'));
delete from ops.jobs where kind in ('msg.turn', 'msg.paper_ask');

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2', 'kind', 'text', 'body', 'Não tenho')));
select results_eq($$ select (select state from cases.needs where id = tests.id('essential')),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn') $$,
  $$ values ('owed', 1) $$, '"não tenho" never dispenses an essential one: the turn answers it');

-- ---------- The essential ones received, the one the client may not have asked ----------

update cases.needs set state = 'accepted' where case_id = tests.id('case_a') and essential;
select is((select need_id from private.papers_owed(tests.id('conv'))), tests.id('optional'),
  'then the one the client may not have');
select is((worker.paper_ask_target(tests.id('conv'), null) -> 'next' ->> 'essential')::boolean, false,
  'said as one they may not have');
select worker.paper_ask_write(tests.id('conv'), 'Se você tiver, mande também.', tests.id('optional'));
delete from ops.jobs where kind in ('msg.turn', 'msg.paper_ask', 'msg.data_check');

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.3', 'kind', 'text', 'body', 'nao tenho.')));
select results_eq($$ select (select state from cases.needs where id = tests.id('optional')),
                            (select paper_asked from msg.conversation_flow where conversation_id = tests.id('conv')),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn'),
                            (select payload ->> 'not_have' from ops.jobs where kind = 'msg.paper_ask') $$,
  $$ values ('not_have', null::uuid, 0, tests.id('optional')::text) $$,
  '"não tenho" lets the case go on without it, and OneJur says so and asks the next');
select is((select count(*)::int from ops.audit_events where action = 'cases.need_not_have' and entity_id = tests.id('optional')::text
           and actor_type = 'client'), 1, 'recorded as the client''s word');

-- ---------- Nothing asked ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.4', 'kind', 'text', 'body', 'Não tenho')));
select is((select count(*)::int from ops.jobs where kind = 'msg.turn'), 1, 'with nothing asked, the turn answers it');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select private.paper_not_have(tests.id('conv'), 'não tenho') $$, '42501', null,
  'a person of a firm never reaches it');
select is((select count(*)::int from cases.needs where id = tests.id('optional')), 0, 'nor sees the other firm''s needs');
select tests.sign_out();

select * from finish();
