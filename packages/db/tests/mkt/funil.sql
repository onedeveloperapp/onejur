-- The Funil (docs/PLANO.md F12; parity MK-001 to MK-013), with two firms: an area's stages, OneJur's four where a
-- script is published and the three it proposes where none is; the subject the turn reads kept apart and followed into
-- a card, opened, moved forward by what the conversation records and never moved again once a person moved it; the
-- firm's own stages read in the conversation, moved at once and undone in one click (counted no more), or suggested
-- where a person decides; lost with a reason and brought back; won when the case opens; the board and the month's
-- funnel, monotonic; stages taken out with their cards; erasure takes the words OneJur read; nothing crosses firms.
select plan(50);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Família'));
select tests.keep('area_t', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Trabalhista'));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
values (tests.id('firm_a'), tests.id('area_a'), 1, 'published',
        '{"tipos": [{"chave": "divorcio", "nome": "Divórcio consensual", "documentos": [], "pecas": []}], "perguntas": []}'::jsonb,
        now());
select tests.keep('script_a', (select id from core.area_scripts where area_id = tests.id('area_a')));
select private.funnel_stages_ensure(tests.id('area_a'));
select private.funnel_stages_ensure(tests.id('area_t'));
select private.funnel_stages_ensure(tests.id('area_b'));

-- ---------- The stages of an area ----------

select results_eq(
  $$ select key, name from mkt.funnel_stages where area_id = tests.id('area_a') and removed_at is null order by position $$,
  $$ values ('novo_contato', 'Novo contato'), ('triagem', 'Triagem'), ('com_pessoa', 'Com uma pessoa'),
            ('proposta', 'Proposta') $$,
  'an area with a published script has OneJur''s four stages');
select results_eq(
  $$ select key, name, proposed from mkt.funnel_stages where area_id = tests.id('area_t') order by position $$,
  $$ values ('novo_contato'::text, 'Novo contato'::text, false), (null, 'Qualificação', true),
            (null, 'Reunião marcada', true), (null, 'Proposta enviada', true) $$,
  'an area with none has Novo contato and the three stages OneJur proposes, each with its line');
select is(private.funnel_stages_ensure(tests.id('area_t')), 0, 'asking again writes nothing');
select tests.keep('novo_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'novo_contato'));
select tests.keep('triagem_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'triagem'));
select tests.keep('pessoa_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'com_pessoa'));
select tests.keep('proposta_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'proposta'));
select tests.keep('novo_t', (select id from mkt.funnel_stages where area_id = tests.id('area_t') and key = 'novo_contato'));
select tests.keep('qualif_t', (select id from mkt.funnel_stages where area_id = tests.id('area_t') and name = 'Qualificação'));
select tests.keep('reuniao_t', (select id from mkt.funnel_stages where area_id = tests.id('area_t') and name = 'Reunião marcada'));
select tests.keep('envio_t', (select id from mkt.funnel_stages where area_id = tests.id('area_t') and name = 'Proposta enviada'));

-- ---------- The subject the turn reads, followed into a card ----------

select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Mari',
    'providerMessageId', 'wamid.f1', 'kind', 'text', 'body', 'Quero me divorciar.'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'contactName', 'Beto',
    'providerMessageId', 'wamid.f2', 'kind', 'text', 'body', 'Fui demitido sem receber.'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990003', 'contactName', 'Cris',
    'providerMessageId', 'wamid.f3', 'kind', 'text', 'body', 'Trabalhei sem carteira assinada.')));
select tests.keep('conv1', (select id from msg.conversations where wa_id = '5562999990001'));
select tests.keep('conv2', (select id from msg.conversations where wa_id = '5562999990002'));
select tests.keep('conv3', (select id from msg.conversations where wa_id = '5562999990003'));

select is((select funnel_due_at from msg.conversation_flow where conversation_id = tests.id('conv1')), null,
  'a conversation whose subject was never read is not followed');
select worker.turn_apply(tests.id('conv1'), jsonb_build_object('path', 'triage', 'reply', 'Qual é o caso?',
  'reply_mode', 'send', 'subject_area', tests.id('area_a'),
  'area_intake', jsonb_build_object('area_id', tests.id('area_a'), 'script_id', tests.id('script_a'), 'type', null,
    'answers', '{}'::jsonb, 'asked', 'tipo', 'tries', 0, 'nome', null, 'etapa', 'perguntas')), null);
select ok((select subject_area_id = tests.id('area_a') and subject_at is not null and subject_end is null
                  and funnel_due_at is not null
           from msg.conversation_flow where conversation_id = tests.id('conv1')),
  'the subject the turn read is kept apart from the attendance, and the conversation is due');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.funnel_follow' and key = tests.id('conv1')::text
                   and state = 'queued'), 'and the Funil follows it');
select is(worker.funnel_facts(tests.id('conv1')) -> 'facts' -> 'intake', '{"step": "perguntas", "asked": true}'::jsonb,
  'the follow reads the triage under way');
select is(worker.funnel_facts(tests.id('conv1')) #> '{facts,origin,opening}', '["Quero me divorciar."]'::jsonb,
  'and what the person wrote as the subject began, for the site''s greeting');

select worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'open', 'stageId', tests.id('triagem_a'),
  'ruleStageId', tests.id('triagem_a'), 'origin', 'organic', 'originDetail', null, 'end', null), 'funil-v1',
  (select funnel_due_at from msg.conversation_flow where conversation_id = tests.id('conv1')));
select tests.keep('card1', (select id from mkt.funnel_cards where conversation_id = tests.id('conv1')));
select results_eq(
  $$ select stage_id, furthest_stage_id, origin, rule_version, outcome from mkt.funnel_cards where id = tests.id('card1') $$,
  $$ values (tests.id('triagem_a'), tests.id('triagem_a'), 'organic', 'funil-v1', null::text) $$,
  'the card opens where the record places it, with its origin and the rule''s version');
select ok((select funnel_due_at is null from msg.conversation_flow where conversation_id = tests.id('conv1'))
          and exists (select 1 from ops.entity_events where entity_type = 'funnel_card'
                        and entity_id = tests.id('card1')::text and kind = 'funnel.opened'),
  'the instant it was due is cleared, and the card''s timeline begins');
select is(worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'open', 'stageId', tests.id('triagem_a'),
  'ruleStageId', tests.id('triagem_a'), 'origin', 'organic', 'end', null), 'funil-v1', null) ->> 'done', 'stale',
  'one card is open per conversation and area');

select worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'follow', 'cardId', tests.id('card1'),
  'stageId', tests.id('pessoa_a'), 'ruleStageId', tests.id('pessoa_a'), 'end', null), 'funil-v1', null);
select results_eq(
  $$ select stage_id, moved_how, qualified_at is not null, moved_by from mkt.funnel_cards where id = tests.id('card1') $$,
  $$ values (tests.id('pessoa_a'), 'record', true, null::uuid) $$,
  'OneJur moves it forward by what the conversation records');
select is((select count(*)::int from ops.work_ledger where kind = 'mkt.card_moved'
             and subject_id = tests.id('card1')::text and undone_at is null), 1,
  'and the move is in what OneJur did');

select tests.sign_in(tests.id('person_a'));
select is(api.funnel_card_move(tests.id('card1'), tests.id('triagem_a')), 'moved', 'a person moves a card, even back');
select tests.sign_out();
select results_eq(
  $$ select stage_id, moved_how, moved_by, held_by_person from mkt.funnel_cards where id = tests.id('card1') $$,
  $$ values (tests.id('triagem_a'), 'person', tests.id('person_a'), true) $$,
  'the card is the person''s now');
select worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'follow', 'cardId', tests.id('card1'),
  'stageId', tests.id('proposta_a'), 'ruleStageId', tests.id('proposta_a'), 'end', null), 'funil-v1', null);
select is((select stage_id from mkt.funnel_cards where id = tests.id('card1')), tests.id('triagem_a'),
  'and OneJur never moves it again');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.funnel_card_moved'
                   and entity_id = tests.id('card1')::text and actor_id = tests.id('person_a')),
  'what the person did is on the record');

-- ---------- The firm's own stages, read in the conversation ----------

select worker.turn_apply(tests.id('conv2'), jsonb_build_object('path', 'team', 'reply', 'Uma pessoa já responde.',
  'reply_mode', 'send', 'call_team', 'Demissão', 'subject_area', tests.id('area_t'), 'subject_end', 'team'), null);
select is(worker.funnel_facts(tests.id('conv2')) #>> '{facts,subject,end}', 'team',
  'how the subject ended is kept: a person of the team was called');
select worker.funnel_apply(tests.id('conv2'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo_t'),
  'ruleStageId', tests.id('novo_t'), 'origin', 'organic', 'end', null), 'funil-v1', null);
select tests.keep('card2', (select id from mkt.funnel_cards where conversation_id = tests.id('conv2')));
select is(jsonb_array_length(worker.funnel_read_target(tests.id('card2')) -> 'candidates'), 3,
  'OneJur reads the conversation with the firm''s stages ahead of the card');
-- One transaction dates every message alike, so the test reads them by their words, not by their order.
select is((select jsonb_object_agg(x ->> 'body', x ->> 'who')
           from jsonb_array_elements(worker.funnel_read_target(tests.id('card2')) -> 'messages') x),
  jsonb_build_object('Fui demitido sem receber.', 'pessoa', 'Uma pessoa já responde.', 'onejur'),
  'each message saying who wrote');
select is(worker.funnel_reading(tests.id('card2'), tests.id('reuniao_t'), 'Pode ser quinta às 15h.', now()), 'moved',
  'a stage the conversation shows moves the card');
select results_eq(
  $$ select stage_id, furthest_stage_id, moved_how, moved_excerpt from mkt.funnel_cards where id = tests.id('card2') $$,
  $$ values (tests.id('reuniao_t'), tests.id('reuniao_t'), 'reading', 'Pode ser quinta às 15h.') $$,
  'with the words that show it');
select is(worker.funnel_read_target(tests.id('card2')), null, 'nothing is read twice');
select tests.sign_in(tests.id('person_a'));
select is(api.funnel_card_undo(tests.id('card2')), 'undone', 'a person undoes what OneJur read in one click');
select throws_ok($$ select api.funnel_card_undo(tests.id('card2')) $$, '22023', 'nothing_to_undo', 'once');
select tests.sign_out();
select results_eq(
  $$ select stage_id, furthest_stage_id, refused_stage_id, held_by_person from mkt.funnel_cards where id = tests.id('card2') $$,
  $$ values (tests.id('novo_t'), tests.id('novo_t'), tests.id('reuniao_t'), true) $$,
  'the card goes back, the stage it went to no longer counts as reached, and the card is the person''s');
select is((select count(*)::int from ops.work_ledger where kind = 'mkt.card_moved'
             and subject_id = tests.id('card2')::text and undone_at is null), 0,
  'and the move is no longer counted as OneJur''s work');

-- ---------- Where a person decides: a suggestion ----------

select tests.sign_in(tests.id('person_a'));
select api.set_autonomy('move_funnel_card', 'approval');
select tests.sign_out();
select worker.turn_apply(tests.id('conv3'), jsonb_build_object('path', 'team', 'reply', 'Uma pessoa já responde.',
  'reply_mode', 'send', 'call_team', 'Carteira', 'subject_area', tests.id('area_t'), 'subject_end', 'team'), null);
select worker.funnel_apply(tests.id('conv3'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo_t'),
  'ruleStageId', tests.id('novo_t'), 'origin', 'organic', 'end', null), 'funil-v1', null);
select tests.keep('card3', (select id from mkt.funnel_cards where conversation_id = tests.id('conv3')));
select is(worker.funnel_reading(tests.id('card3'), tests.id('qualif_t'), 'Contei tudo o que aconteceu.', now()),
  'suggested', 'where the firm wants a person to decide, the move waits as a suggestion');
select ok(exists (select 1 from ops.attention where kind = 'mkt.funnel_suggestion'
                   and subject_id = tests.id('card3')::text),
  'for whoever reads the attendance');
select tests.sign_in(tests.id('person_a'));
select is(api.funnel_suggestion_answer(tests.id('card3'), true), 'moved', 'a person accepts it');
select tests.sign_out();
select ok((select stage_id = tests.id('qualif_t') and moved_how = 'suggestion' and held_by_person
           from mkt.funnel_cards where id = tests.id('card3'))
          and not exists (select 1 from ops.attention where kind = 'mkt.funnel_suggestion'
                            and subject_id = tests.id('card3')::text),
  'the card moves with the excerpt and the line closes');

-- ---------- Lost, brought back, won ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.funnel_card_lose(tests.id('card3'), 'Porque sim', null) $$, '22023', 'reason_invalid',
  'a card is lost only with a reason of the platform or of the firm');
select api.funnel_card_lose(tests.id('card3'), 'Achou caro', null);
select tests.sign_out();
select results_eq(
  $$ select outcome, lost_reason, closed_at is not null from mkt.funnel_cards where id = tests.id('card3') $$,
  $$ values ('lost'::text, 'Achou caro'::text, true) $$, 'lost with the reason');
select tests.sign_in(tests.id('person_a'));
select is(api.funnel_card_move(tests.id('card3'), tests.id('novo_t')), 'reopened', 'and brought back by a move');
select tests.sign_out();

select worker.turn_apply(tests.id('conv1'), jsonb_build_object('path', 'case', 'reply', 'Pronto.', 'reply_mode', 'send',
  'area_intake', null, 'open_case', jsonb_build_object('area_id', tests.id('area_a'), 'summary', null,
  'name', 'Maria da Silva Teste', 'case_type', 'Divórcio consensual', 'script_id', tests.id('script_a')),
  'link_text', 'Envie pelo link:'), 'https://onejur.exemplo');
select tests.keep('case1', (select id from cases.cases where org_id = tests.id('firm_a')));
select is((worker.funnel_facts(tests.id('conv1')) #>> '{facts,case_opened}')::uuid, tests.id('case1'),
  'the follow reads the case opened for the conversation''s person');
select worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'follow', 'cardId', tests.id('card1'),
  'stageId', null, 'ruleStageId', null, 'end', jsonb_build_object('outcome', 'won', 'caseId', tests.id('case1'))),
  'funil-v1', null);
select results_eq(
  $$ select outcome, case_id from mkt.funnel_cards where id = tests.id('card1') $$,
  $$ values ('won', tests.id('case1')) $$, 'the case opened ends the card, even one a person holds');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.funnel_card_move(tests.id('card1'), tests.id('triagem_a')) $$, '22023', 'case_opened',
  'and nobody moves it out of "Caso aberto"');

-- ---------- The board and the month's funnel ----------

select is(api.funnel_board(null, null) -> 'areas',
  jsonb_build_array(jsonb_build_object('id', tests.id('area_a'), 'name', 'Família'),
                    jsonb_build_object('id', tests.id('area_t'), 'name', 'Trabalhista')),
  'the board lists the firm''s own areas by name, and opens on the first');
select tests.sign_out();
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), null, 'Sem quadro', 'person');
select tests.sign_in(tests.id('person_a'));
select is((api.funnel_board(null, null) ->> 'unboarded')::int, 1,
  'and counts the areas with no board, so an empty Funil never says the firm has no area');
select tests.sign_out();
update core.firm_areas set removed_at = now() where org_id = tests.id('firm_a') and name = 'Sem quadro';
select tests.sign_in(tests.id('person_a'));
select is(api.funnel_board(tests.id('area_a'), null) -> 'numbers' ->> 'won', '1', 'with the month''s cases');
select ok((with steps as (select (x ->> 'reached')::int as reached, o
                          from jsonb_array_elements(api.funnel_reach(tests.id('area_t'), null) -> 'stages')
                               with ordinality as s (x, o)),
                ordered as (select reached, lag(reached) over (order by o) as before from steps)
           select bool_and(before is null or reached <= before) from ordered),
  'the month''s funnel never grows from one stage to the next');

-- ---------- Stages taken out ----------

select api.funnel_card_move(tests.id('card2'), tests.id('envio_t'));
select is(api.funnel_stages_save(tests.id('area_t'),
  jsonb_build_array(jsonb_build_object('id', tests.id('novo_t')),
    jsonb_build_object('id', tests.id('qualif_t'), 'name', 'Qualificação', 'rule', 'O assunto é da área e a pessoa contou o que aconteceu.'),
    jsonb_build_object('id', tests.id('reuniao_t'), 'name', 'Reunião marcada', 'rule', 'A pessoa marcou dia e hora para falar com um advogado.')),
  '{}'::jsonb, null) ->> 'saved', 'false', 'a stage taken out with open cards asks where they go');
select api.funnel_stages_save(tests.id('area_t'),
  jsonb_build_array(jsonb_build_object('id', tests.id('novo_t')),
    jsonb_build_object('id', tests.id('qualif_t'), 'name', 'Qualificação', 'rule', 'O assunto é da área e a pessoa contou o que aconteceu.'),
    jsonb_build_object('id', tests.id('reuniao_t'), 'name', 'Reunião marcada', 'rule', 'A pessoa marcou dia e hora para falar com um advogado.')),
  jsonb_build_object(tests.id('envio_t')::text, tests.id('reuniao_t')), null);
select tests.sign_out();
select results_eq(
  $$ select f.stage_id, f.moved_how, s.removed_at is not null
     from mkt.funnel_cards f, mkt.funnel_stages s where f.id = tests.id('card2') and s.id = tests.id('envio_t') $$,
  $$ values (tests.id('reuniao_t'), 'stage_removed'::text, true) $$, 'and they go where the person said');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.funnel_stages_save(tests.id('area_t'),
    jsonb_build_array(jsonb_build_object('id', tests.id('qualif_t'), 'name', 'Qualificação', 'rule', 'O assunto é da área.')),
    jsonb_build_object(tests.id('novo_t')::text, tests.id('qualif_t'), tests.id('reuniao_t')::text, tests.id('qualif_t')),
    null) $$, '22023', 'one_stages_stay', 'OneJur''s own stages never leave');
select tests.sign_out();

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.funnel_card(tests.id('card1')), null, 'another firm reads none of its cards');
select throws_ok($$ select api.funnel_card_move(tests.id('card2'), tests.id('novo_t')) $$, 'P0002', 'card_not_found',
  'nor moves one');
select is(api.funnel_board(null, null) -> 'cards', '[]'::jsonb, 'and its own board has only its own');
select tests.sign_out();

-- ---------- Erasure takes the words OneJur read ----------

insert into core.people (org_id, full_name) values (tests.id('firm_a'), 'Cristiano Exemplo Teste');
update msg.conversations set person_id = (select id from core.people where full_name = 'Cristiano Exemplo Teste')
where id = tests.id('conv3');
select private.person_forget(tests.id('firm_a'), (select id from core.people where full_name = 'Cristiano Exemplo Teste'),
  tests.id('person_a'));
select ok((select moved_excerpt is null and suggested_excerpt is null from mkt.funnel_cards where id = tests.id('card3'))
          and not exists (select 1 from ops.entity_events where entity_type = 'funnel_card'
                            and entity_id = tests.id('card3')::text and detail ? 'excerpt'),
  'erasing the person takes the excerpts of their card and its timeline');

-- ---------- The firm's end takes its conversations with a subject read ----------

-- As admin.delete_account ends a firm: the area's key sets the subject's area to null an instant before the flow goes
-- with its conversation, and the check takes that moment instead of refusing the firm's end.
select ok(exists (select 1 from msg.conversation_flow where org_id = tests.id('firm_a') and subject_area_id is not null),
  'the firm has a conversation with a subject read');
select set_config('app.erasure', 'on', true);
select lives_ok($$ delete from core.firms where id = tests.id('firm_a') $$,
  'a firm whose conversations have a subject read is deleted whole');
select set_config('app.erasure', 'off', true);

select * from finish();
