-- The triage by an area's script in the conversation (docs/PLANO.md F4; parity AT-029), with two firms: the turn reads
-- the area's published script and how the firm treats its clients; the triage's state is kept and cleared by the turn;
-- "Quero seguir" opens the case of the area for the name the client gave, with the kind of case and the version of the
-- script the triage followed, and the client's link; nothing crosses firms.
select plan(7);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'familia', 'Família', 'person'), (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
values (tests.id('firm_a'), tests.id('area_a'), 1, 'published',
        '{"tipos": [{"chave": "divorcio", "nome": "Divórcio consensual", "documentos": [], "pecas": []}], "perguntas": []}'::jsonb,
        now());
select tests.keep('script_a', (select id from core.area_scripts where area_id = tests.id('area_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Mari',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Quero me divorciar.')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));

select is((worker.turn_target(tests.id('conv')) #>> '{areas,0,script,id}')::uuid, tests.id('script_a'),
  'the turn reads the area''s published script');
select is(worker.turn_target(tests.id('conv')) ->> 'treatment', 'voce', 'and how the firm treats its clients');
select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'triage', 'reply', 'Qual o seu nome?', 'reply_mode', 'send',
  'area_intake', jsonb_build_object('area_id', tests.id('area_a'), 'script_id', tests.id('script_a'), 'type', 'divorcio',
  'answers', '{}'::jsonb, 'asked', 'nome', 'tries', 0, 'nome', null, 'etapa', 'nome')), null);
select is(worker.turn_target(tests.id('conv')) #>> '{intake,etapa}', 'nome', 'the next turn reads where the triage stands');
select is((select area_intake ->> 'etapa' from msg.conversation_flow where conversation_id = tests.id('conv')), 'nome',
  'the triage''s state is kept');
select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'case', 'reply', 'Pronto.', 'reply_mode', 'send',
  'area_intake', null, 'open_case', jsonb_build_object('area_id', tests.id('area_a'), 'summary', null,
  'name', 'Maria da Silva Teste', 'case_type', 'Divórcio consensual', 'script_id', tests.id('script_a')),
  'link_text', 'Envie pelo link:'), 'https://onejur.exemplo');
select results_eq($$ select k.case_type, k.area_script_id, p.full_name, k.origin
                     from cases.cases k join cases.parties x on x.case_id = k.id join core.people p on p.id = x.person_id
                     where k.org_id = tests.id('firm_a') $$,
  $$ values ('Divórcio consensual', tests.id('script_a'), 'Maria da Silva Teste', 'conversation') $$,
  '"Quero seguir" opens the case with the kind, the script''s version and the name the client gave');
select is((select area_intake from msg.conversation_flow where conversation_id = tests.id('conv')), null,
  'and the triage''s state is cleared');
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from cases.cases where org_id = tests.id('firm_a')), 0, 'another firm reads none of it');
select tests.sign_out();

select * from finish();
