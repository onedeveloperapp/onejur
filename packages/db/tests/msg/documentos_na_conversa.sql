-- The documents on the WhatsApp (docs/PLANO.md F4; parity AT-012, AT-034, AT-040), with two firms: the conversation
-- owes the case's essential documents one at a time; OneJur asks one and keeps it as asked; a file that arrives then is
-- fetched (not answered by the turn), kept among the firm's files, and joins the case as the document asked, checked as
-- one sent by the link; the next one is asked after; a type the uploads do not take is refused; nothing crosses firms.
select plan(12);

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
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
select tests.keep('conv', (select id from msg.conversations));
update msg.conversations set person_id = tests.id('maria');

select ok((select count(*) from private.papers_owed(tests.id('conv'))) > 0, 'the conversation owes the case''s documents');
select tests.keep('first', (select need_id from private.papers_owed(tests.id('conv')) limit 1));
select is(worker.paper_ask_write(tests.id('conv'), 'Agora me mande o documento.', tests.id('first')), true,
  'OneJur asks one');
select is((select paper_asked from msg.conversation_flow where conversation_id = tests.id('conv')), tests.id('first'),
  'and keeps it as asked');
delete from ops.jobs where kind = 'msg.turn';

-- ---------- A file arrives ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.2', 'kind', 'image', 'body', null,
  'media', jsonb_build_object('id', 'sim:sim/x/1', 'mimeType', 'image/jpeg', 'filename', null))));
select tests.keep('photo', (select id from msg.messages where wa_message_id = 'wamid.2'));
select results_eq($$ select (select media_state from msg.messages where id = tests.id('photo')),
                            (select count(*)::int from ops.jobs where kind = 'msg.fetch_media' and key = tests.id('photo')::text),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn') $$,
  $$ values ('fetching', 1, 0) $$, 'the file is fetched, and the turn does not answer it');
select tests.keep('file', (select r.file_id from worker.media_reserve(tests.id('photo'), 120000, 'image/jpeg', null) r));
select is((select purpose || ':' || state from docs.files where id = tests.id('file')), 'upload:reserved',
  'reserved among the client''s uploads before its bytes are written');
select is(worker.media_stored(tests.id('photo'), tests.id('file')), true, 'kept, it joins the case');
select results_eq($$ select need_id, source, state, file_id from docs.case_documents where case_id = tests.id('case_a') $$,
  $$ values (tests.id('first'), 'client', 'checking', tests.id('file')) $$, 'as the document asked, to be checked');
select is((select count(*)::int from ops.jobs where kind = 'docs.check_document'), 1, 'checked as one sent by the link');
select results_eq($$ select (select paper_asked from msg.conversation_flow where conversation_id = tests.id('conv')),
                            (select payload ->> 'received' from ops.jobs where kind = 'msg.paper_ask') $$,
  $$ values (null::uuid, tests.id('first')::text) $$, 'then what came is said back and the next one asked');
select is(worker.paper_ask_target(tests.id('conv'), tests.id('first')) #>> '{received,kind}',
  (select kind from cases.needs where id = tests.id('first')), 'the word about it reads what came');

-- ---------- A type the uploads do not take ----------

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.3', 'kind', 'document', 'body', null,
  'media', jsonb_build_object('id', 'sim:sim/x/2', 'mimeType', 'application/zip', 'filename', 'coisas.zip'))));
select is((select count(*)::int from worker.media_reserve((select id from msg.messages where wa_message_id = 'wamid.3'),
  1000, 'application/zip', 'coisas.zip')), 0, 'a type the uploads do not take is refused');
select is((select media_state from msg.messages where wa_message_id = 'wamid.3'), 'refused', 'and the message says so');

select * from finish();
