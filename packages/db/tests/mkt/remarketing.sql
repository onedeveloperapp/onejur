-- The Remarketing (docs/PLANO.md F12; parity MK-014 to MK-020), with two firms: a stage's rule saved by who decides for
-- the firm, never on "Com uma pessoa", given back to the proposal; what the rule reads of a card and what the worker
-- stores of it, with the instant it wakes at; a message sent once per step of a silence, as OneJur's in the
-- conversation, counted in what OneJur did when it went, and refused past SAIR, with a person or past the 24 hours; the
-- card lost for the silence, and back when the person writes, unless a person acted on it; the loss undone, the
-- remarketing stopped and started again; the page; the nets; nothing crosses firms.
select plan(59);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'));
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
select private.funnel_stages_ensure(tests.id('area_a'));
select private.funnel_stages_ensure(tests.id('area_t'));
select private.funnel_stages_ensure(tests.id('area_b'));
select tests.keep('novo_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'novo_contato'));
select tests.keep('triagem_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'triagem'));
select tests.keep('pessoa_a', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'com_pessoa'));
select tests.keep('novo_t', (select id from mkt.funnel_stages where area_id = tests.id('area_t') and key = 'novo_contato'));

-- ---------- A stage's rule ----------

select tests.sign_in(tests.id('person_a'));
select is(api.remarketing_rule_save(tests.id('triagem_a'), true, '{120,1440}', 2880, 'Sem resposta'), 'saved',
  'who decides for the firm saves a stage''s rule');
select tests.sign_out();
select results_eq(
  $$ select followup_enabled, followup_steps, followup_lose_after, followup_lose_reason, followup_by
     from mkt.funnel_stages where id = tests.id('triagem_a') $$,
  $$ values (true, '{120,1440}'::int[], 2880, 'Sem resposta', tests.id('person_a')) $$,
  'with the hours before each message and what follows the last');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.remarketing_rule_save(tests.id('pessoa_a'), true, '{120}', null, null) $$,
  '22023', 'team_stage', '"Com uma pessoa" never has one');
select throws_ok($$ select api.remarketing_rule_save(tests.id('triagem_a'), true, '{60,60,60,60}', null, null) $$,
  '22023', 'steps_invalid', 'at most three messages');
select throws_ok($$ select api.remarketing_rule_save(tests.id('triagem_a'), true, '{30}', null, null) $$,
  '22023', 'steps_invalid', 'each after an hour at least');
select throws_ok($$ select api.remarketing_rule_save(tests.id('triagem_a'), true, '{120}', 2880, 'Sumiu') $$,
  '22023', 'reason_invalid', 'lost only with one of the reasons');
select is(api.remarketing_rule_save(tests.id('triagem_a'), null, null, null, null), 'proposal',
  'the stage is given back to OneJur''s proposal');
select tests.sign_out();
select ok((select followup_enabled is null and followup_steps is null and followup_at is null
           from mkt.funnel_stages where id = tests.id('triagem_a')), 'with nothing of its own');
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.remarketing_rule_save(tests.id('triagem_a'), false, '{}', null, null) $$,
  '42501', 'not_allowed', 'a lawyer reads the rules and does not change them');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.remarketing_rule_save(tests.id('triagem_a'), false, '{}', null, null) $$,
  'P0002', 'stage_not_found', 'nor does another firm');
select tests.sign_out();

-- ---------- A card, what the rule reads of it and what the worker stores ----------

select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Mari',
    'providerMessageId', 'wamid.r1', 'kind', 'text', 'body', 'Quero me divorciar.'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'contactName', 'Beto',
    'providerMessageId', 'wamid.r2', 'kind', 'text', 'body', 'Fui demitido sem receber.')));
select tests.keep('conv1', (select id from msg.conversations where wa_id = '5562999990001'));
select tests.keep('conv2', (select id from msg.conversations where wa_id = '5562999990002'));
select worker.turn_apply(tests.id('conv1'), jsonb_build_object('path', 'triage', 'reply', 'Qual é o caso?',
  'reply_mode', 'send', 'subject_area', tests.id('area_a')), null);
select worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo_a'),
  'ruleStageId', tests.id('novo_a'), 'origin', 'organic', 'originDetail', null, 'end', null), 'funil-v1', null);
select tests.keep('card1', (select id from mkt.funnel_cards where conversation_id = tests.id('conv1')));
select ok((select followup_due_at is not null from mkt.funnel_cards where id = tests.id('card1'))
          and exists (select 1 from ops.jobs where kind = 'mkt.followup_settle' and key = tests.id('card1')::text),
  'a card the Funil opens is due, and the Remarketing looks at it');
select is(worker.followup_facts(tests.id('card1')) -> 'stage',
  jsonb_build_object('key', 'novo_contato', 'proposed', true, 'saved', null),
  'the rule reads OneJur''s stage of an area with a script, which follows the proposal');
select is(worker.followup_facts(tests.id('card1')) -> 'proposal',
  '{"hours": [3, 20], "lose_hours": 72, "lose_reason": "Sem resposta"}'::jsonb, 'and the platform''s proposal');
select is(worker.followup_facts(tests.id('card1')) -> 'conversation' ->> 'withOneJur', 'true',
  'the conversation with OneJur');
select is(worker.followup_facts(tests.id('card1')) -> 'card' ->> 'current', 'true',
  'the card of the conversation''s subject, the only one followed');
select is(worker.followup_facts(tests.id('card1')) -> 'holds',
  '{"optedOut": false, "meeting": false, "approval": false, "numberActive": true}'::jsonb,
  'and nothing holds OneJur back');

select is(worker.followup_store(tests.id('card1'),
  jsonb_build_object('state', 'waiting', 'step', 0, 'total', 2, 'nextAt', now() + interval '3 hours',
                     'loseAt', null, 'reason', 'Sem resposta'),
  'remarketing-v1', (select followup_due_at from mkt.funnel_cards where id = tests.id('card1'))), 'waiting',
  'the worker stores where the card stands');
select results_eq(
  $$ select followup_state, followup_step, followup_total, followup_next_at, followup_version, followup_due_at
     from mkt.funnel_cards where id = tests.id('card1') $$,
  $$ values ('waiting', 0::smallint, 2::smallint, now() + interval '3 hours', 'remarketing-v1', null::timestamptz) $$,
  'with the instant of the next message, and is due no more');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.followup_send' and key = tests.id('card1')::text
                    and run_at = now() + interval '3 hours'), 'and wakes at that instant');
select throws_ok($$ select worker.followup_store(tests.id('card1'), '{"state": "waiting"}'::jsonb, 'remarketing-v1',
  null) $$, '22023', 'followup_state_invalid', 'a state waiting with no instant is refused');

-- ---------- A message sent ----------

select is(worker.followup_send(tests.id('card1'), 1, 2,
  (select last_inbound_at from msg.conversations where id = tests.id('conv1')),
  'Oi, Mari. Sigo por aqui para continuarmos a nossa conversa.', 'ai', 'remarketing-v1'), 'sent',
  'the first message of the silence goes');
select results_eq(
  $$ select m.direction, m.author, m.state, m.reply, n.kind, n.state, n.occurrence like '%:1'
     from msg.messages m join ops.outbound_notices n on n.id = m.notice_id
     where m.conversation_id = tests.id('conv1') and m.notice_id is not null $$,
  $$ values ('out', 'onejur', 'queued', false, 'mkt.remarketing', 'sending', true) $$,
  'as OneJur''s message in the conversation, with its notice of the step');
select ok(exists (select 1 from ops.jobs j join msg.messages m on j.key = m.id::text
                  where j.kind = 'msg.send' and m.conversation_id = tests.id('conv1') and m.notice_id is not null),
  'through the outbox');
select is((select detail from ops.entity_events where entity_type = 'funnel_card'
             and entity_id = tests.id('card1')::text and kind = 'remarketing.sent'),
  '{"step": 1, "total": 2}'::jsonb, 'the card''s timeline says it');
select is(worker.followup_send(tests.id('card1'), 1, 2,
  (select last_inbound_at from msg.conversations where id = tests.id('conv1')), 'Outra vez.', 'ai', 'remarketing-v1'),
  'kept', 'each step of a silence goes once');
select is(jsonb_path_query_array(worker.followup_facts(tests.id('card1')), '$.marks[*].kind'), '["sent"]'::jsonb,
  'the rule reads it as a mark of the silence');
update msg.messages set state = 'sending' where conversation_id = tests.id('conv1') and notice_id is not null;
select worker.message_sent((select id from msg.messages where conversation_id = tests.id('conv1') and notice_id is not null),
  'sent', 'wamid.out1', null);
select ok(exists (select 1 from ops.work_ledger where kind = 'mkt.remarketing_sent' and org_id = tests.id('firm_a'))
          and not exists (select 1 from ops.work_ledger where kind = 'msg.client_notice'),
  'what went is in what OneJur did, as a message of remarketing');
select is((select state from ops.outbound_notices where kind = 'mkt.remarketing'), 'sent', 'and its notice says so');

insert into msg.stops (org_id, wa_id, source) values (tests.id('firm_a'), '5562999990001', 'keyword');
select is(worker.followup_send(tests.id('card1'), 2, 2,
  (select last_inbound_at from msg.conversations where id = tests.id('conv1')), 'Sigo à disposição.', 'ai',
  'remarketing-v1'), 'opted_out', 'nothing goes after SAIR');
delete from msg.stops where org_id = tests.id('firm_a');
update msg.conversations set holder = 'person', held_by = tests.id('person_a') where id = tests.id('conv1');
select is(worker.followup_send(tests.id('card1'), 2, 2,
  (select last_inbound_at from msg.conversations where id = tests.id('conv1')), 'Sigo à disposição.', 'ai',
  'remarketing-v1'), 'team', 'nor while a person of the firm has the conversation');
update msg.conversations set holder = 'onejur', held_by = null, last_inbound_at = now() - interval '25 hours'
where id = tests.id('conv1');
select is(worker.followup_send(tests.id('card1'), 2, 2,
  (select last_inbound_at from msg.conversations where id = tests.id('conv1')), 'Sigo à disposição.', 'ai',
  'remarketing-v1'), 'window', 'nor past the 24 hours of WhatsApp');
update msg.conversations set last_inbound_at = now() where id = tests.id('conv1');

-- ---------- Lost for the silence, and back ----------

select is(worker.followup_lose(tests.id('card1'), 'Sem resposta', 2), 'lost', 'OneJur loses the card for the silence');
select results_eq(
  $$ select outcome, lost_reason from mkt.funnel_cards where id = tests.id('card1') $$,
  $$ values ('lost', 'Sem resposta') $$, 'with the stage''s reason');
select is((select detail from ops.entity_events where entity_type = 'funnel_card'
             and entity_id = tests.id('card1')::text and kind = 'funnel.lost'),
  jsonb_build_object('by', 'remarketing', 'steps', 2, 'reason', 'Sem resposta', 'from', tests.id('novo_a')),
  'the timeline says the loss was the Remarketing''s, after how many messages');
select is(jsonb_path_query_array(worker.followup_facts(tests.id('card1')), '$.marks[*].kind'),
  '["sent", "lost"]'::jsonb, 'and the rule reads it');
select is(worker.followup_lose(tests.id('card1'), 'Sem resposta', 2), 'ended', 'a card that ended is not lost again');

select worker.followup_store(tests.id('card1'),
  jsonb_build_object('state', 'lost', 'step', 1, 'total', 2, 'reason', 'Sem resposta'), 'remarketing-v1', null);
update mkt.funnel_cards set closed_at = now() - interval '1 hour' where id = tests.id('card1');
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Mari',
    'providerMessageId', 'wamid.r3', 'kind', 'text', 'body', 'Desculpe a demora, ainda quero.')));
select is((select outcome from mkt.funnel_cards where id = tests.id('card1')), null,
  'the person who writes after the loss brings the card back');
select is((select detail from ops.entity_events where entity_type = 'funnel_card'
             and entity_id = tests.id('card1')::text and kind = 'funnel.reopened'),
  jsonb_build_object('by', 'remarketing', 'stage', (select stage_id from mkt.funnel_cards where id = tests.id('card1'))),
  'and the timeline says why, with the stage it came back to');

select worker.followup_lose(tests.id('card1'), 'Sem resposta', 2);
select worker.followup_store(tests.id('card1'),
  jsonb_build_object('state', 'lost', 'step', 2, 'total', 2, 'reason', 'Sem resposta'), 'remarketing-v1', null);
update mkt.funnel_cards set closed_at = now() - interval '1 hour' where id = tests.id('card1');
update ops.entity_events set at = now() - interval '2 hours'
where entity_type = 'funnel_card' and entity_id = tests.id('card1')::text;
select tests.sign_in(tests.id('person_a'));
select api.funnel_card_lose(tests.id('card1'), 'Achou caro', null);
select tests.sign_out();
update mkt.funnel_cards set followup_state = 'lost' where id = tests.id('card1');
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Mari',
    'providerMessageId', 'wamid.r4', 'kind', 'text', 'body', 'Oi de novo.')));
select is((select outcome from mkt.funnel_cards where id = tests.id('card1')), 'lost',
  'a loss a person made their own stays lost when the person writes');

-- ---------- Undone, stopped and started again ----------

select worker.turn_apply(tests.id('conv2'), jsonb_build_object('path', 'team', 'reply', 'Uma pessoa já responde.',
  'reply_mode', 'send', 'subject_area', tests.id('area_t')), null);
select worker.funnel_apply(tests.id('conv2'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo_t'),
  'ruleStageId', tests.id('novo_t'), 'origin', 'organic', 'originDetail', null, 'end', null), 'funil-v1', null);
select tests.keep('card2', (select id from mkt.funnel_cards where conversation_id = tests.id('conv2')));
select worker.followup_lose(tests.id('card2'), 'Achou caro', 1);
select worker.followup_store(tests.id('card2'),
  jsonb_build_object('state', 'lost', 'step', 1, 'total', 1, 'reason', 'Achou caro'), 'remarketing-v1', null);
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.remarketing_undo(tests.id('card2')) $$, 'P0002', 'card_not_found',
  'another firm never touches the card');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is(api.remarketing_undo(tests.id('card2')), 'undone', 'a person of the firm undoes the loss in a click');
select tests.sign_out();
select results_eq(
  $$ select outcome, followup_state from mkt.funnel_cards where id = tests.id('card2') $$,
  $$ values (null::text, 'kept') $$, 'the card is back, and its remarketing of that silence is over');
select ok(exists (select 1 from ops.entity_events where entity_id = tests.id('card2')::text
                    and kind = 'remarketing.undone' and actor_type = 'person')
          and exists (select 1 from ops.audit_events where action = 'mkt.remarketing_undone'
                        and entity_id = tests.id('card2')::text),
  'on the timeline and on the record');
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.remarketing_undo(tests.id('card2')) $$, '22023', 'loss_not_undoable',
  'a card not lost by the Remarketing has nothing to undo');
select is(api.remarketing_restart(tests.id('card2')), 'restarted', 'the remarketing starts again');
select tests.sign_out();
select worker.followup_store(tests.id('card2'),
  jsonb_build_object('state', 'waiting', 'step', 0, 'total', 2, 'nextAt', now() + interval '1 hour'), 'remarketing-v1',
  null);
select tests.sign_in(tests.id('lawyer_a'));
select is(api.remarketing_stop(tests.id('card2')), 'stopped', 'and a person stops it');
select throws_ok($$ select api.remarketing_stop(tests.id('card2')) $$, '22023', 'nothing_to_stop',
  'once');
select tests.sign_out();
select is((select array_agg(kind order by kind) from ops.entity_events
           where entity_id = tests.id('card2')::text and kind like 'remarketing.%'),
  '{remarketing.restarted,remarketing.stopped,remarketing.undone}'::text[], 'each act on the card''s timeline');

-- ---------- What the screens read ----------

update ops.outbound_notices set reserved_at = now() - interval '1 minute' where kind = 'mkt.remarketing';
select tests.sign_in(tests.id('person_a'));
select is(api.remarketing(tests.id('area_a'), null) -> 'area' ->> 'name', 'Família', 'the page reads the area asked for');
select is(jsonb_array_length(api.remarketing(tests.id('area_a'), null) -> 'stages'), 4, 'with its stages');
select is(api.remarketing(tests.id('area_a'), null) -> 'numbers',
  '{"sent": 1, "people": 1, "answered": 1, "lost": 1}'::jsonb,
  'the month''s numbers: the messages and their people, who answered, the cards lost for the silence');
select is(api.remarketing(tests.id('area_a'), null) #>> '{may,rules}', 'true', 'who decides for the firm changes the rules');
select is(api.funnel_card(tests.id('card2')) #>> '{card,followup,state}', 'stopped',
  'the card''s panel says where its remarketing stands');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is(api.remarketing(tests.id('area_a'), null) #>> '{may,rules}', 'false', 'a lawyer reads them');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.remarketing(tests.id('area_a'), null) #>> '{area,id}', tests.id('area_b')::text,
  'another firm reads only its own areas');
select is(api.remarketing(tests.id('area_a'), null) #>> '{numbers,sent}', '0', 'and its own numbers');
select tests.sign_out();
select is(api.remarketing(null, null), null, 'nobody signed in reads nothing');

-- ---------- The nets ----------

delete from ops.jobs where kind in ('mkt.followup_send', 'mkt.followup_settle');
update mkt.funnel_cards set followup_state = 'waiting', followup_next_at = now() - interval '1 minute', followup_due_at = null
where id = tests.id('card2');
select is(worker.reconcile_followup_send(), 1, 'a waiting card with no job gets one');
update mkt.funnel_cards set followup_due_at = now() - interval '5 minutes' where id = tests.id('card1');
select is(worker.reconcile_followup_settle(), 1, 'and a card due for a while with no job is looked at again');

select * from finish();
