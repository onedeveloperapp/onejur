-- The Conteúdo (docs/PLANO.md F12; parity MK-039 to MK-049), with two firms: the settings given by who decides for the
-- firm, or set aside the first time, and the line that asks for them; the week's readings of the areas, what they read
-- of the attendance and the ideas they keep; the firm's weeks as the rule planned them; a pauta written, failed or
-- stale, and the day it goes to its art and from it to the lawyer (the Artes themselves in artes.sql); the approval by a lawyer at the OAB, by the fingerprint, never while the
-- rule finds something, by the ones listed; a change that voids it; the publication with the network's link; a piece
-- taken out; the lines of attention and the need of the OAB; the board; the nets; the Agenda and the Hoje; nothing
-- crosses firms.
select plan(107);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'));
select tests.keep('lawyer2_a', tests.person('advogado.dois.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer2_a'));
select tests.keep('attendant_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('attendant_a'), 'atendimento');
insert into core.bar_registrations (user_id, uf, number) values
  (tests.id('lawyer_a'), 'GO', '38301'),
  (tests.id('lawyer2_a'), 'SP', '120456');
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_a'), 'passageiro', 'Direito do Passageiro', 'module'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('familia', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Família'));
select tests.keep('trabalho', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Trabalhista'));
select tests.keep('passageiro', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro'));
select tests.keep('familia_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
values (tests.id('firm_a'), tests.id('familia'), 1, 'published',
        '{"tipos": [], "perguntas": [], "duvidas": "Quem fica com a guarda dos filhos."}'::jsonb, now());

-- Conversations of both firms: Mari asks about a divorce, in the 30 days to the Sunday before.
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-cccccccc', null, '5562900000011', 'Simulador');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select api.whatsapp_connect(null, 'simulator', 'sim-dddddddd', null, '5562900000012', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-cccccccc', 'from', '5562999991001', 'contactName', 'Mari',
    'providerMessageId', 'wamid.c1', 'kind', 'text', 'body', 'Como faço para me divorciar sem brigar?'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-dddddddd', 'from', '5562999991002', 'contactName', 'Beto',
    'providerMessageId', 'wamid.c2', 'kind', 'text', 'body', 'Quero saber da guarda do meu filho.')));
select tests.keep('conv_a', (select id from msg.conversations where wa_id = '5562999991001'));
select worker.turn_apply(tests.id('conv_a'), jsonb_build_object('path', 'triage', 'reply', 'Qual é o caso?',
  'reply_mode', 'send', 'subject_area', tests.id('familia')), null);
update msg.messages set created_at = private.brasilia_start(date_trunc('week', private.brasilia_today())::date - 3)
where conversation_id = tests.id('conv_a') and direction = 'in';
update msg.conversations set last_message_at = now() where id = tests.id('conv_a');

-- ---------- The settings, and the line that asks for them ----------

select ok(exists (select 1 from private.attention_content_settings() where org_id = tests.id('firm_a'))
          and exists (select 1 from private.attention_content_settings() where org_id = tests.id('firm_b')),
  'a firm with areas and conversations is asked for its Conteúdo''s settings');
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.content_settings_save('{"instagram": "@lima", "per_week": "3"}'::jsonb) $$,
  '42501', 'not_allowed', 'a lawyer does not set the Conteúdo');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.content_settings_save('{"per_week": "3"}'::jsonb) $$,
  '22023', 'no_network', 'with no network');
select throws_ok($$ select api.content_settings_save('{"instagram": "@lima", "per_week": "9"}'::jsonb) $$,
  '22023', 'per_week_invalid', 'at most seven a week');
select throws_ok($$ select api.content_settings_save('{"instagram": "@li ma", "per_week": "3"}'::jsonb) $$,
  '22023', 'address_invalid', 'an address with a space');
select throws_ok(format($$ select api.content_settings_save('{"instagram": "@lima", "per_week": "3",
  "approvers": "listed", "approver_ids": ["%s"]}'::jsonb) $$, tests.id('attendant_a')),
  '22023', 'approvers_invalid', 'only a lawyer of the firm at the OAB is listed');
select throws_ok(format($$ select api.content_settings_save('{"instagram": "@lima", "per_week": "3",
  "area_ids": ["%s"]}'::jsonb) $$, tests.id('familia_b')),
  '22023', 'areas_invalid', 'nor another firm''s area');
select is(api.content_settings_save(format('{"instagram": "@lima.advocacia", "linkedin": "https://www.linkedin.com/company/lima",
  "per_week": "3", "area_ids": ["%s", "%s", "%s"]}', tests.id('familia'), tests.id('trabalho'),
  tests.id('passageiro'))::jsonb), '{"first": true}'::jsonb, 'who decides for the firm sets it, the first time');
select tests.sign_out();
select results_eq(
  $$ select per_week, approvers, area_ids is null, content_since is not null, plan_at is not null
     from mkt.settings where org_id = tests.id('firm_a') $$,
  $$ values (3::smallint, 'any_lawyer', true, true, true) $$,
  'every area chosen is kept as all, and OneJur plans now');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.content_plan' and key = tests.id('firm_a')::text),
  'the plan is enqueued');
select ok(not exists (select 1 from private.attention_content_settings() where org_id = tests.id('firm_a')),
  'and the line that asked closes');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.content_settings_saved'
                    and org_id = tests.id('firm_a') and metadata ->> 'first' = 'true'
                    and metadata ->> 'instagram' = 'true'), 'on the record, never the addresses');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.content_decline() $$, '22023', 'content_on', 'set up, it is no longer set aside');
select is(api.content_settings_save('{"instagram": "@lima.advocacia", "per_week": "2"}'::jsonb),
  '{"first": false}'::jsonb, 'changed later');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select lives_ok($$ select api.content_decline() $$, 'firm B sets it aside the first time');
select tests.sign_out();
select ok(not exists (select 1 from private.attention_content_settings() where org_id = tests.id('firm_b'))
          and not exists (select 1 from mkt.settings where org_id = tests.id('firm_b') and content_since is not null),
  'and is asked no more');

-- ---------- The week's readings ----------

select is(worker.content_readings_open(tests.id('firm_a')), 3, 'one reading a week for each area of the firm');
select is(worker.content_readings_open(tests.id('firm_a')), 0, 'once a week');
select is(worker.content_readings_open(tests.id('firm_b')), 0, 'never for a firm that set it aside');
select is((select count(*)::int from ops.jobs j join mkt.asked_topics t on j.key = t.id::text
           where j.kind = 'mkt.topics_read' and t.org_id = tests.id('firm_a')), 3, 'each goes to its reading');
select tests.keep('read_f', (select id from mkt.asked_topics where area_id = tests.id('familia')));
select tests.keep('read_t', (select id from mkt.asked_topics where area_id = tests.id('trabalho')));
select tests.keep('read_p', (select id from mkt.asked_topics where area_id = tests.id('passageiro')));
select is((select period_to - period_from from mkt.asked_topics where id = tests.id('read_f')), 29,
  'of the 30 days to the Sunday before');
select results_eq(
  $$ select t ->> 'area', (t ->> 'conversations')::int, t -> 'questions', t ->> 'doubts'
     from worker.topics_target(tests.id('read_f')) t $$,
  $$ values ('Família', 1, '["Como faço para me divorciar sem brigar?"]'::jsonb, 'Quem fica com a guarda dos filhos.') $$,
  'it reads the person''s questions of the area and the doubts its script answers');
select is((worker.topics_target(tests.id('read_t')) ->> 'conversations')::int, 0, 'an area nobody wrote about');

select is(worker.topics_read(tests.id('read_f'), jsonb_build_object('conversas', 1, 'mensagens', 1, 'temas',
  jsonb_build_array(
    jsonb_build_object('titulo', 'Divórcio consensual: como funciona', 'chave', 'divorcio-consensual',
      'perguntas', 4, 'exemplos', jsonb_build_array('Como faço para me divorciar sem brigar?'), 'de', 'atendimento',
      'ideia', null),
    jsonb_build_object('titulo', 'Guarda compartilhada', 'chave', 'guarda-compartilhada', 'perguntas', 0,
      'exemplos', '[]'::jsonb, 'de', 'roteiro', 'ideia', null),
    jsonb_build_object('titulo', 'Proibido — com travessão', 'chave', 'travessao', 'perguntas', 1,
      'exemplos', '[]'::jsonb, 'de', 'atendimento', 'ideia', null))), 'read'), 'read',
  'what the AI found is kept');
select results_eq(
  $$ select title, origin, asked, status from mkt.content_pieces where org_id = tests.id('firm_a') order by asked desc $$,
  $$ values ('Divórcio consensual: como funciona', 'atendimento', 4, 'ideia'),
            ('Guarda compartilhada', 'roteiro', 0, 'ideia') $$,
  'each subject an idea, a text against the copy rules left out');
select results_eq(
  $$ select state, topics, conversations, jsonb_array_length(subjects) from mkt.asked_topics where id = tests.id('read_f') $$,
  $$ values ('done', 2, 1, 2) $$, 'the reading keeps its counts and the subjects, for the Site too');
select ok(exists (select 1 from ops.work_ledger where kind = 'mkt.topics_read' and org_id = tests.id('firm_a')),
  'on OneJur''s ledger');
select is(worker.topics_read(tests.id('read_f'), '{"temas": []}'::jsonb, 'read'), 'done', 'a reading is kept once');
select is(worker.topics_read(tests.id('read_t'), '{"conversas": 0, "mensagens": 0}'::jsonb, 'empty'), 'empty',
  'an area with nothing to read, with no AI');
select is(worker.topics_read(tests.id('read_p'), null, 'held'), 'held', 'held while the AI is not available');
select ok((select state = 'due' and asked_at is not null from mkt.asked_topics where id = tests.id('read_p')),
  'still due, asked a day later');
select is(worker.topics_read(tests.id('read_p'), null, 'failed'), 'failed', 'or failed for good');
select throws_ok($$ select worker.topics_read(tests.id('read_f'), null, 'whatever') $$, '22023', 'outcome_invalid',
  'an outcome it does not know');

-- A subject asked again adds to its idea.
insert into mkt.asked_topics (org_id, area_id, period_from, period_to)
values (tests.id('firm_a'), tests.id('familia'), current_date - 60, current_date - 31);
select is(worker.topics_read((select id from mkt.asked_topics where area_id = tests.id('familia') and state = 'due'),
  jsonb_build_object('temas', jsonb_build_array(jsonb_build_object('titulo', 'Divórcio consensual sem brigar',
    'chave', 'divorcio-consensual', 'perguntas', 6, 'exemplos', '[]'::jsonb, 'de', 'atendimento', 'ideia', null))),
  'read'), 'read', 'read again');
select results_eq(
  $$ select count(*)::int, max(asked), max(title) from mkt.content_pieces where topic_key = 'divorcio-consensual' $$,
  $$ values (1, 6, 'Divórcio consensual sem brigar') $$, 'the idea takes the new count and words');
select tests.keep('idea1', (select id from mkt.content_pieces where topic_key = 'divorcio-consensual'));
select tests.keep('idea2', (select id from mkt.content_pieces where topic_key = 'guarda-compartilhada'));

-- ---------- The firm's weeks ----------

select results_eq(
  $$ select (t ->> 'per_week')::int, t -> 'networks', jsonb_array_length(t -> 'ideas'), t -> 'ideas' -> 0 ->> 'id'
     from worker.content_plan_target(tests.id('firm_a')) t $$,
  $$ values (2, '["instagram"]'::jsonb, 2, tests.id('idea1')::text) $$,
  'the rule reads the firm''s week and its ideas, most asked first');
select is(worker.content_plan_target(tests.id('firm_b')), null, 'nothing for a firm that set it aside');
select is(worker.content_planned(tests.id('firm_a'), jsonb_build_array(
    jsonb_build_object('id', tests.id('idea1'), 'day', private.brasilia_today() + 10, 'network', 'instagram'),
    jsonb_build_object('id', tests.id('idea2'), 'day', private.brasilia_today() + 3, 'network', 'linkedin'),
    jsonb_build_object('id', tests.id('idea2'), 'day', private.brasilia_today() + 30, 'network', 'instagram')),
  'conteudo-v1'), 1, 'it keeps what the rule planned, never a network the firm lacks nor a day out of the two weeks');
select results_eq(
  $$ select status, network, format, ratio, planned_rule, work from mkt.content_pieces where id = tests.id('idea1') $$,
  $$ values ('em_fila', 'instagram', 'carrossel', '4:5', 'conteudo-v1', 'write') $$,
  'the idea goes to its day, its pauta owed to OneJur');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.content_write' and key = tests.id('idea1')::text),
  'and the writing is enqueued');
select is((select plan_at from mkt.settings where org_id = tests.id('firm_a')),
  private.brasilia_start(private.brasilia_today() + 1) + interval '6 hours', 'OneJur plans again tomorrow at six');
select is(worker.content_planned(tests.id('firm_a'), jsonb_build_array(
    jsonb_build_object('id', tests.id('idea2'), 'day', private.brasilia_today() + 10, 'network', 'instagram')),
  'conteudo-v1'), 0, 'a day holds one piece');
select throws_ok($$ select worker.content_planned(tests.id('firm_a'), '[]'::jsonb, 'x') $$, '22023', 'rule_invalid',
  'with the rule''s version');

-- ---------- A pauta written ----------

select results_eq(
  $$ select t ->> 'work', t ->> 'title', t ->> 'firm', (t ->> 'has_logo')::boolean
     from worker.content_write_target(tests.id('idea1')) t $$,
  $$ values ('write', 'Divórcio consensual sem brigar', 'Escritório de Teste A', false) $$,
  'what the writing reads');
select is(worker.content_written(tests.id('idea1'), now() - interval '1 day', '{}'::jsonb), 'stale',
  'a writing for another request is not kept');
select is(worker.content_written(tests.id('idea1'), (select work_at from mkt.content_pieces where id = tests.id('idea1')),
  null), 'failed', 'a writing the AI never gave is said');
select ok((select work_failed_at is not null and work = 'write' from mkt.content_pieces where id = tests.id('idea1')),
  'and still owed');
select throws_ok($$ select worker.content_written(tests.id('idea1'),
  (select work_at from mkt.content_pieces where id = tests.id('idea1')),
  '{"formato": "carrossel", "gancho": "Divórcio sem briga!", "legenda": "Uma legenda longa o bastante.",
    "slides": [{"role": "gancho", "title": "Sem briga"}], "check": {"version": "publicidade-v1", "findings": []}}'::jsonb) $$,
  '22023', 'output_invalid', 'a text against the copy rules is refused');
select is(worker.content_written(tests.id('idea1'), (select work_at from mkt.content_pieces where id = tests.id('idea1')),
  '{"formato": "carrossel", "gancho": "Divórcio sem briga: é possível.", "tipo_gancho": "pergunta",
    "legenda": "O divórcio consensual pode ser feito em cartório.\nSalve para consultar.",
    "slides": [{"role": "gancho", "label": "DIVÓRCIO", "title": "Sem briga", "lines": [], "cards": [], "figure": null},
               {"role": "chamada", "label": "SALVE", "title": "Guarde esta regra", "lines": [], "cards": [], "figure": null}],
    "check": {"version": "publicidade-v1", "findings": [], "swapped": [{"de": "o melhor", "para": "um"}], "ai": {"pontos": []}}}'::jsonb),
  'em_fila', 'a pauta written ten days before its day waits in the queue');
select results_eq(
  $$ select work is null, work_failed_at is null, written_at is not null, hook, format from mkt.content_pieces
     where id = tests.id('idea1') $$,
  $$ values (true, true, true, 'Divórcio sem briga: é possível.', 'carrossel') $$, 'with its texts');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.art_ask' and key = tests.id('idea1')::text
                    and run_at = private.brasilia_start(private.brasilia_today() + 5) + interval '6 hours'),
  'and goes to its art five days before its day');
select ok(exists (select 1 from ops.work_ledger where kind = 'mkt.pauta_written' and subject_id = tests.id('idea1')::text),
  'on OneJur''s ledger');
select is(worker.content_advance(tests.id('idea1')), 'em_fila', 'not before');
update mkt.content_pieces set planned_on = private.brasilia_today() + 4 where id = tests.id('idea1');
select is(worker.content_advance(tests.id('idea1')), 'produzindo', 'then it goes to its art');
select is(worker.art_drawn((select id from mkt.content_arts where piece_id = tests.id('idea1')),
  '{"outcome": "falhou", "problem": "renderer"}'::jsonb, null), 'falhou', 'and from it to the lawyer, drawn or not');
select results_eq(
  $$ select subject_type, for_user, detail from ops.attention
     where kind = 'mkt.peca_validacao' and org_id = tests.id('firm_a') $$,
  $$ values ('firm', null::uuid, '{"count": 1}'::jsonb) $$,
  'the line for the firm''s lawyers opens');

-- ---------- The need of the OAB ----------

select tests.sign_in(tests.id('lawyer_a'));
select ok(exists (select 1 from api.my_attention() where kind = 'mkt.peca_validacao'),
  'a lawyer at the OAB sees the piece that waits');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select ok(not exists (select 1 from api.my_attention() where kind = 'mkt.peca_validacao'),
  'a partner with no registration at the OAB does not');

-- ---------- The approval ----------

select throws_ok(format($$ select api.content_piece_approve('%s', 'x') $$, tests.id('idea1')), '42501', 'not_allowed',
  'nor approves it');
select tests.sign_out();
select set_config('tests.hash1', (select private.content_hash(hook, caption, slides) from mkt.content_pieces
                                  where id = tests.id('idea1')), true);
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.content_piece_approve('%s', 'x') $$, tests.id('idea1')), '40001', 'piece_changed',
  'a lawyer approves only the texts they read');
select tests.sign_out();
update mkt.content_pieces set check_result = jsonb_set(check_result, '{findings}',
  '[{"code": "price", "where": "legenda"}]'::jsonb) where id = tests.id('idea1');
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.content_piece_approve('%s', '%s') $$, tests.id('idea1'),
  current_setting('tests.hash1')), '22023', 'check_findings', 'never while the OAB''s rule finds something');
select tests.sign_out();
update mkt.content_pieces set check_result = jsonb_set(check_result, '{findings}', '[]'::jsonb)
where id = tests.id('idea1');
select tests.sign_in(tests.id('lawyer_a'));
select lives_ok(format($$ select api.content_piece_approve('%s', '%s') $$, tests.id('idea1'),
  current_setting('tests.hash1')), 'approved by the fingerprint of what the lawyer read');
select tests.sign_out();
select results_eq(
  $$ select status, approved_by, approved_hash = private.content_hash(hook, caption, slides)
     from mkt.content_pieces where id = tests.id('idea1') $$,
  $$ values ('aguardando', tests.id('lawyer_a'), true) $$, 'waiting to be published, with who approved');
select ok(not exists (select 1 from ops.attention where kind = 'mkt.peca_validacao' and org_id = tests.id('firm_a'))
          and exists (select 1 from ops.attention where kind = 'mkt.peca_publicar' and org_id = tests.id('firm_a')
                        and due_at = private.brasilia_start(private.brasilia_today() + 4)),
  'the line moves to the publication, due on its day');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.content_piece_approved'
                    and entity_id = tests.id('idea1')::text and metadata ? 'hash'), 'on the record with what it was');

-- ---------- A change voids it ----------

select tests.sign_in(tests.id('attendant_a'));
select throws_ok(format($$ select api.content_piece_change('%s', 'x') $$, tests.id('idea1')), '22023', 'note_invalid',
  'a change says what changes');
select lives_ok(format($$ select api.content_piece_change('%s', 'Fale também do cartório.') $$, tests.id('idea1')),
  'any person of the firm asks a change');
select tests.sign_out();
select results_eq(
  $$ select status, work, approved_at is null, art_rounds, change_note from mkt.content_pieces where id = tests.id('idea1') $$,
  $$ values ('em_fila', 'rewrite', true, 0, 'Fale também do cartório.') $$,
  'OneJur rewrites it, the approval voided');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.content_rewrite' and key = tests.id('idea1')::text)
          and not exists (select 1 from ops.attention where kind = 'mkt.peca_publicar' and org_id = tests.id('firm_a')),
  'in the background lane, and the publication waits no more');
select is(worker.content_written(tests.id('idea1'), (select work_at from mkt.content_pieces where id = tests.id('idea1')),
  '{"formato": "post", "gancho": "Divórcio no cartório: é possível.", "legenda": "O divórcio consensual pode ser feito em cartório.",
    "slides": [{"role": "gancho", "label": "DIVÓRCIO", "title": "No cartório", "lines": [], "cards": [], "figure": null}],
    "check": {"version": "publicidade-v1", "findings": []}}'::jsonb),
  'produzindo', 'rewritten, it goes back to its art at once');
select is(worker.art_drawn((select id from mkt.content_arts where piece_id = tests.id('idea1') and state = 'pedida'),
  '{"outcome": "falhou", "problem": "renderer"}'::jsonb, null), 'falhou', 'and from it to the lawyer');
select is((select change_note from mkt.content_pieces where id = tests.id('idea1')), null, 'the request answered');

-- ---------- The ones listed ----------

select tests.sign_in(tests.id('person_a'));
select api.content_settings_save(format('{"instagram": "@lima.advocacia", "per_week": "2", "approvers": "listed",
  "approver_ids": ["%s"]}', tests.id('lawyer2_a'))::jsonb);
select tests.sign_out();
select results_eq(
  $$ select subject_type, for_user from ops.attention where kind = 'mkt.peca_validacao' and org_id = tests.id('firm_a') $$,
  $$ values ('person', tests.id('lawyer2_a')) $$, 'the line goes to each lawyer the firm listed');
select set_config('tests.hash2', (select private.content_hash(hook, caption, slides) from mkt.content_pieces
                                  where id = tests.id('idea1')), true);
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.content_piece_approve('%s', '%s') $$, tests.id('idea1'),
  current_setting('tests.hash2')), '42501', 'not_allowed', 'a lawyer the firm did not list does not approve');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer2_a'));
select lives_ok(format($$ select api.content_piece_approve('%s', '%s') $$, tests.id('idea1'),
  current_setting('tests.hash2')), 'the one listed does');

-- ---------- The publication ----------

select throws_ok(format($$ select api.content_piece_publish('%s', 'https://www.linkedin.com/posts/lima_1') $$,
  tests.id('idea1')), '22023', 'link_wrong_network', 'the link of the piece''s network only');
select throws_ok(format($$ select api.content_piece_publish('%s', 'http://www.instagram.com/p/abc') $$,
  tests.id('idea1')), '22023', 'link_invalid', 'by https');
select lives_ok(format($$ select api.content_piece_publish('%s', 'https://www.instagram.com/p/abc123/') $$,
  tests.id('idea1')), 'published with the post''s link');
select tests.sign_out();
select results_eq(
  $$ select status, published_link, published_by from mkt.content_pieces where id = tests.id('idea1') $$,
  $$ values ('publicado', 'https://www.instagram.com/p/abc123/', tests.id('lawyer2_a')) $$, 'as published');
select ok(not exists (select 1 from ops.attention where org_id = tests.id('firm_a')
                        and kind in ('mkt.peca_validacao', 'mkt.peca_publicar')), 'nothing waits');

-- ---------- Taken out, its art asked now ----------

select tests.sign_in(tests.id('attendant_a'));
select throws_ok(format($$ select api.content_art_ask('%s') $$, tests.id('idea2')), '22023',
  'piece_not_ready', 'only a written piece is asked its art');
select lives_ok(format($$ select api.content_piece_drop('%s') $$, tests.id('idea2')), 'an idea is taken out');
select throws_ok(format($$ select api.content_piece_drop('%s') $$, tests.id('idea1')), '22023', 'piece_not_open',
  'a piece published stays');
select tests.sign_out();
select results_eq(
  $$ select status, removed_from, removed_by from mkt.content_pieces where id = tests.id('idea2') $$,
  $$ values ('fora', 'ideia', tests.id('attendant_a')) $$, 'out, with where it was and who took it');

-- ---------- The board ----------

insert into mkt.content_pieces (org_id, area_id, origin, title, topic_key)
values (tests.id('firm_a'), tests.id('passageiro'), 'atendimento', 'Voo cancelado: o que fazer', 'voo-cancelado');
select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select jsonb_array_length(b -> 'pieces'), (b -> 'may' ->> 'settings')::boolean, (b -> 'may' ->> 'approve')::boolean,
            b -> 'settings' ->> 'approvers', jsonb_array_length(b -> 'lawyers'), (b -> 'did' ->> 'written')::int,
            (b -> 'did' ->> 'swapped')::int
     from api.content_board() b $$,
  $$ values (1, false, false, 'listed', 2, 2, 0) $$,
  'the board of the firm''s own areas, what this lawyer may do, the lawyers and what OneJur did');
select is((select jsonb_agg(p ->> 'title') from jsonb_array_elements(api.content_board(tests.id('passageiro')) -> 'pieces') p),
  '["Voo cancelado: o que fazer"]'::jsonb, 'a module''s area only once it is chosen');
select is(api.content_board() -> 'reading' ->> 'state', 'failed', 'and says the reading that failed');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select b -> 'may' -> 'settings', b -> 'may' -> 'approve', b -> 'may' -> 'act' from api.content_board() b $$,
  $$ values ('true'::jsonb, 'false'::jsonb, 'true'::jsonb) $$,
  'a partner with no OAB sets the Conteúdo and acts, never approves, each said as true or false');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.content_board() -> 'pieces'), 0, 'firm B reads nothing of firm A');
select throws_ok(format($$ select api.content_piece_drop('%s') $$, tests.id('idea1')), 'P0002', 'piece_not_found',
  'nor acts on it');
select tests.sign_out();
select is(api.content_board(), null, 'nothing for whoever is not of a firm');

-- ---------- The nets ----------

update mkt.settings set plan_at = now() - interval '1 minute' where org_id = tests.id('firm_a');
delete from ops.jobs where kind like 'mkt.%';
select is(worker.reconcile_content_plan(), 1, 'a firm due gets its plan');
insert into mkt.content_pieces (org_id, area_id, status, origin, title, topic_key, network, planned_on, work, work_at)
values (tests.id('firm_a'), tests.id('trabalho'), 'em_fila', 'atendimento', 'Horas extras', 'horas-extras',
        'instagram', private.brasilia_today() + 12, 'write', now()),
       (tests.id('firm_a'), tests.id('trabalho'), 'em_fila', 'atendimento', 'Férias vencidas', 'ferias-vencidas',
        'instagram', private.brasilia_today() + 13, 'rewrite', now());
select is(worker.reconcile_content_write(), 1, 'a pauta owed gets its writing');
select is(worker.reconcile_content_rewrite(), 1, 'a change asked gets its rewriting');
update mkt.asked_topics set state = 'due', read_at = null, asked_at = null where id = tests.id('read_t');
select is(worker.reconcile_topics_read(), 1, 'a reading due gets its job');
insert into mkt.content_pieces (org_id, area_id, status, origin, title, topic_key, network, planned_on, hook, caption,
                                written_at)
values (tests.id('firm_a'), tests.id('trabalho'), 'em_fila', 'atendimento', 'Aviso prévio', 'aviso-previo',
        'instagram', private.brasilia_today() + 2, 'Aviso prévio: o que é', 'O aviso prévio é um direito.', now());
select is(worker.reconcile_art_ask(), 1, 'a written piece near its day goes to its art');
select set_eq(
  $$ select kind, subject_type, subject_id from ops.attention
     where org_id = tests.id('firm_a') and kind in ('mkt.peca_validacao', 'mkt.peca_publicar') $$,
  $$ select kind, subject_type, subject_id from private.content_due(tests.id('firm_a')) $$,
  'the hourly check agrees with what the commands kept');

-- ---------- The Agenda and the Hoje ----------

-- Days no piece of the nets holds (today plus 2, 10, 12 and 13): one still waiting from last week, one today, one three
-- weeks ahead, and a module's on another day.
insert into mkt.content_pieces (org_id, area_id, status, origin, title, network, planned_on, written_at) values
  (tests.id('firm_a'), tests.id('familia'), 'em_validacao', 'atendimento', 'Pensão em atraso', 'instagram',
   date_trunc('week', private.brasilia_today())::date - 2, now()),
  (tests.id('firm_a'), tests.id('familia'), 'em_validacao', 'atendimento', 'Partilha de bens', 'instagram',
   private.brasilia_today(), now()),
  (tests.id('firm_a'), tests.id('familia'), 'em_fila', 'atendimento', 'União estável', 'instagram',
   date_trunc('week', private.brasilia_today())::date + 21, null),
  (tests.id('firm_a'), tests.id('passageiro'), 'em_fila', 'atendimento', 'Bagagem extraviada', 'instagram',
   private.brasilia_today() + 1, null);
select set_eq(
  $$ select p ->> 'title' from jsonb_array_elements(private.agenda_items(tests.id('firm_a'), private.brasilia_today() - 1,
       private.brasilia_today() + 25, true) -> 'content') p $$,
  $$ values ('Divórcio consensual sem brigar'), ('Aviso prévio'), ('Horas extras'), ('Férias vencidas'),
            ('Partilha de bens'), ('União estável') $$,
  'the Agenda draws the pieces with a day of the firm''s own areas, never an idea, one taken out nor a module''s');
select is((select (p ->> 'day')::date from jsonb_array_elements(private.agenda_items(tests.id('firm_a'),
    private.brasilia_today() - 1, private.brasilia_today() + 25, true) -> 'content') p
  where p ->> 'title' = 'Divórcio consensual sem brigar'), private.brasilia_today(),
  'a published piece on the day it went out');
select is(private.agenda_items(tests.id('firm_a'), private.brasilia_today() - 1, private.brasilia_today() + 25, false)
  -> 'content', '[]'::jsonb, 'never in the e-mail of the morning nor the calendar link');
select is(private.agenda_items(tests.id('firm_b'), private.brasilia_today() - 1, private.brasilia_today() + 25, true)
  -> 'content', '[]'::jsonb, 'nor in another firm''s Agenda');
select set_config('tests.week', date_trunc('week', private.brasilia_today())::date::text, true);
select tests.sign_in(tests.id('attendant_a'));
select is((api.agenda_me() ->> 'content_on')::boolean, true, 'the Agenda knows the firm has its Conteúdo on');
select results_eq(
  $$ select (w ->> 'on')::boolean, (w ->> 'from')::date, (w ->> 'to')::date from api.content_week() w $$,
  $$ select true, w, w + 6 from (select current_setting('tests.week')::date as w) x $$,
  'the Hoje reads the week from Monday to Sunday');
select set_eq(
  $$ select p ->> 'title' from jsonb_array_elements(api.content_week() -> 'pieces') p
     where p ->> 'title' <> 'Aviso prévio' $$,
  $$ values ('Divórcio consensual sem brigar'), ('Pensão em atraso'), ('Partilha de bens') $$,
  'the week''s pieces of the firm''s own areas, with one still waiting from before');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((api.agenda_me() ->> 'content_on')::boolean, false, 'a firm that set it aside has no calendar of it');
select is(api.content_week(), '{"on": false}'::jsonb, 'nor a card of it on the Hoje');
select tests.sign_out();
select is(api.content_week(), null, 'nothing for whoever is not of a firm');

select * from finish();
