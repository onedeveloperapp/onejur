-- What the Remarketing did, said in the conversation (atendimento-19, MK-016), with two firms: the card lost for a
-- silence is a line of the thread with its reason and the card a person of the firm may undo there, never in a
-- support visit; once undone, the loss can no longer be undone and the undo is a line with who and the stage it went
-- back to; a card back because the person answered is a line with its stage; another firm reads none of it.
select plan(8);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'));
update core.profiles set display_name = 'Advogada A' where id = tests.id('lawyer_a');
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person');
select tests.keep('area_f', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Família'));
select tests.keep('area_t', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Trabalhista'));
select private.funnel_stages_ensure(tests.id('area_f'));
select private.funnel_stages_ensure(tests.id('area_t'));
select tests.keep('novo_f', (select id from mkt.funnel_stages where area_id = tests.id('area_f') and key = 'novo_contato'));
select tests.keep('novo_t', (select id from mkt.funnel_stages where area_id = tests.id('area_t') and key = 'novo_contato'));
select set_config('tests.stage_f', (select name from mkt.funnel_stages where id = tests.id('novo_f')), true);
select set_config('tests.stage_t', (select name from mkt.funnel_stages where id = tests.id('novo_t')), true);

select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Mari',
    'providerMessageId', 'wamid.c1', 'kind', 'text', 'body', 'Quero me divorciar.'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'contactName', 'Beto',
    'providerMessageId', 'wamid.c2', 'kind', 'text', 'body', 'Fui demitido sem receber.')));
select tests.keep('conv1', (select id from msg.conversations where wa_id = '5562999990001'));
select tests.keep('conv2', (select id from msg.conversations where wa_id = '5562999990002'));
select worker.turn_apply(tests.id('conv1'), jsonb_build_object('path', 'triage', 'reply', 'Qual é o caso?',
  'reply_mode', 'send', 'subject_area', tests.id('area_f')), null);
select worker.turn_apply(tests.id('conv2'), jsonb_build_object('path', 'triage', 'reply', 'Qual é o caso?',
  'reply_mode', 'send', 'subject_area', tests.id('area_t')), null);
select worker.funnel_apply(tests.id('conv1'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo_f'),
  'ruleStageId', tests.id('novo_f'), 'origin', 'organic', 'originDetail', null, 'end', null), 'funil-v1', null);
select worker.funnel_apply(tests.id('conv2'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo_t'),
  'ruleStageId', tests.id('novo_t'), 'origin', 'organic', 'originDetail', null, 'end', null), 'funil-v1', null);
select tests.keep('card1', (select id from mkt.funnel_cards where conversation_id = tests.id('conv1')));
select tests.keep('card2', (select id from mkt.funnel_cards where conversation_id = tests.id('conv2')));

-- The lines of the Remarketing in a conversation's thread, as the reader reads them.
create function pg_temp.line(p_conversation uuid, p_kind text) returns jsonb language sql stable as $$
  select e -> 'detail' || jsonb_build_object('by', e -> 'by')
  from jsonb_array_elements(api.conversation_thread(p_conversation) -> 'events') e
  where e ->> 'kind' = p_kind
  order by e ->> 'at' desc
  limit 1
$$;
grant execute on function pg_temp.line(uuid, text) to authenticated;

-- ---------- Lost for the silence, and undone in the conversation ----------

select worker.followup_lose(tests.id('card1'), 'Sem resposta', 2);
select worker.followup_store(tests.id('card1'),
  jsonb_build_object('state', 'lost', 'step', 2, 'total', 2, 'reason', 'Sem resposta'), 'remarketing-v1', null);

select tests.sign_in(tests.id('person_a'));
select is(pg_temp.line(tests.id('conv1'), 'funnel.lost'),
  jsonb_build_object('card', tests.id('card1'), 'reason', 'Sem resposta', 'undo', true, 'by', null),
  'the loss for the silence is a line of the thread, with its reason, that the reader may undo there');
select set_config('app.visit', 'on', true);
select is(pg_temp.line(tests.id('conv1'), 'funnel.lost') -> 'undo', 'false'::jsonb, 'never in a support visit');
select set_config('app.visit', '', true);
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is(api.conversation_thread(tests.id('conv1')), null, 'another firm reads nothing of the conversation');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select is(api.remarketing_undo(tests.id('card1')), 'undone', 'a person of the firm undoes the loss');
select is(pg_temp.line(tests.id('conv1'), 'remarketing.undone'),
  jsonb_build_object('stage', current_setting('tests.stage_f'), 'card',
    tests.id('card1'), 'undo', false, 'by', 'Advogada A'),
  'the undo is a line, with who and the stage the card went back to');
select is(pg_temp.line(tests.id('conv1'), 'funnel.lost') -> 'undo', 'false'::jsonb,
  'and the loss can no longer be undone');
select tests.sign_out();

-- ---------- Back because the person answered ----------

select worker.followup_lose(tests.id('card2'), 'Sem resposta', 1);
select worker.followup_store(tests.id('card2'),
  jsonb_build_object('state', 'lost', 'step', 1, 'total', 1, 'reason', 'Sem resposta'), 'remarketing-v1', null);
update mkt.funnel_cards set closed_at = now() - interval '1 hour' where id = tests.id('card2');
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990002', 'contactName', 'Beto',
    'providerMessageId', 'wamid.c3', 'kind', 'text', 'body', 'Desculpe, ainda quero.')));
select is((select outcome from mkt.funnel_cards where id = tests.id('card2')), null,
  'the person who answers brings the card back');
select tests.sign_in(tests.id('person_a'));
select is(pg_temp.line(tests.id('conv2'), 'funnel.reopened'),
  jsonb_build_object('stage', current_setting('tests.stage_t'), 'card',
    tests.id('card2'), 'undo', false, 'by', null),
  'and the thread says the card went back to its stage');
select tests.sign_out();

select * from finish();
