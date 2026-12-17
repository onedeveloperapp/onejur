-- The lead's origin by name and the thanks after the money (docs/PLANO.md F12; parity MK-033, MK-034, AT-035, CA-014),
-- with two firms: the turn keeps on the conversation the name the person said referred the firm, the first said, on
-- one line, never a mark of the masking; the Funil reads it with the subject, and its card opens with the origin
-- referral and the name; the case the card becomes comes by referral; the contact's card says it, and another firm reads
-- nothing; once the client confirms on their link that their money arrived, the case's notices are asked again and the
-- thanks is owed once per case, within the 24 hours after, to who never said no to the firm's marketing and while
-- OneJur holds their conversation, for a case closed meanwhile too; erasing the person takes the name from the
-- conversation and from the card; and the reading of the subject in force is the one that reads the name.
select plan(30);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.indicacao.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'), (tests.id('firm_b'), 'trabalhista', 'Trabalhista', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select private.funnel_stages_ensure(tests.id('area_a'));
select tests.keep('novo', (select id from mkt.funnel_stages where area_id = tests.id('area_a') and key = 'novo_contato'));
select tests.sign_in(tests.id('person_a'));
select tests.keep('number_a', api.whatsapp_connect(null, 'simulator', 'sim-indica-a', null, '5562900000601', 'Simulador'));
select tests.sign_out();
delete from ops.jobs where kind = 'msg.turn';
select api.whatsapp_deliver('simulator', jsonb_build_array(
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-indica-a', 'from', '5562999990601',
    'contactName', 'Pessoa Indicada Teste', 'providerMessageId', 'wamid.indica.1', 'kind', 'text',
    'body', 'Boa tarde. A Joana Ribeiro me indicou vocês. Fui demitido e não recebi a rescisão.',
    'timestamp', now() - interval '1 minute'),
  jsonb_build_object('type', 'message', 'phoneNumberId', 'sim-indica-a', 'from', '5562999990602',
    'contactName', 'Outra Pessoa Teste', 'providerMessageId', 'wamid.indica.2', 'kind', 'text',
    'body', 'Oi, me falaram de vocês.', 'timestamp', now() - interval '1 minute')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990601'));
select tests.keep('conv2', (select id from msg.conversations where wa_id = '5562999990602'));

-- ---------- Who referred the firm, by name ----------

select is((select referred_by from msg.conversation_flow where conversation_id = tests.id('conv')), null,
  'a conversation names nobody before OneJur reads it');
select is(worker.turn_apply(tests.id('conv'), jsonb_build_object('seen_until', now(), 'path', 'team', 'reply', null,
  'reply_mode', 'send', 'call_team', 'Demissão sem a rescisão', 'subject_area', tests.id('area_a'),
  'subject_end', 'team', 'referred_by', E'  Joana \n  Ribeiro '), null) ->> 'done', 'applied',
  'the turn applies what it read');
select results_eq($$ select referred_by, referred_at is not null from msg.conversation_flow
                     where conversation_id = tests.id('conv') $$,
  $$ values ('Joana Ribeiro', true) $$, 'the conversation keeps the name the person said, on one line, with when');
select worker.turn_apply(tests.id('conv'), jsonb_build_object('seen_until', now(), 'path', 'team', 'reply', null,
  'reply_mode', 'send', 'call_team', 'De novo', 'referred_by', 'Carla Mendes'), null);
select is((select referred_by from msg.conversation_flow where conversation_id = tests.id('conv')), 'Joana Ribeiro',
  'the first name said stays');
select worker.turn_apply(tests.id('conv2'), jsonb_build_object('seen_until', now(), 'path', 'team', 'reply', null,
  'reply_mode', 'send', 'call_team', 'Assunto', 'referred_by', '[nome 1]'), null);
select worker.turn_apply(tests.id('conv2'), jsonb_build_object('seen_until', now(), 'path', 'team', 'reply', null,
  'reply_mode', 'send', 'call_team', 'Assunto', 'referred_by', '12 3'), null);
select is((select referred_by from msg.conversation_flow where conversation_id = tests.id('conv2')), null,
  'a mark of the masking, or words with no letter, name nobody');
select throws_ok($$ update msg.conversation_flow set referred_by = ' Ana', referred_at = now()
                    where conversation_id = tests.id('conv2') $$, '23514', null,
  'the table refuses a name not kept on one trimmed line');

-- ---------- The Funil and the case ----------

select is(worker.funnel_facts(tests.id('conv')) #>> '{facts,origin,referred_by}', 'Joana Ribeiro',
  'the Funil reads who referred the person with the subject');
update msg.conversation_flow set referred_at = subject_at - interval '8 days' where conversation_id = tests.id('conv');
select is(worker.funnel_facts(tests.id('conv')) #>> '{facts,origin,referred_by}', null,
  'a name said more than seven days before the subject is not its origin');
update msg.conversation_flow set referred_at = now() where conversation_id = tests.id('conv');
select worker.funnel_apply(tests.id('conv'), jsonb_build_object('act', 'open', 'stageId', tests.id('novo'),
  'ruleStageId', tests.id('novo'), 'origin', 'referral', 'originDetail', 'Joana Ribeiro', 'end', null), 'funil-v1',
  (select funnel_due_at from msg.conversation_flow where conversation_id = tests.id('conv')));
select tests.keep('card', (select id from mkt.funnel_cards where conversation_id = tests.id('conv')));
select results_eq($$ select origin, origin_detail from mkt.funnel_cards where id = tests.id('card') $$,
  $$ values ('referral', 'Joana Ribeiro') $$, 'the card opens with the origin referral and the name');

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 30);
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select set_config('tests.link', api.client_link_make(tests.id('case_a'))::text, true);
select is(api.conversation_thread(tests.id('conv')) -> 'referral' ->> 'name', 'Joana Ribeiro',
  'the contact''s card says who referred the person');
select is(api.conversation_thread(tests.id('conv2')) ->> 'referral', null, 'and nothing where nobody was named');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.conversation_thread(tests.id('conv')), null, 'another firm reads nothing of it');
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('party_a', (select id from cases.parties where case_id = tests.id('case_a')));
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
select private.funnel_card_ended(tests.id('card'), 'won', tests.id('case_a'), null, null);
select is((select channel from cases.cases where id = tests.id('case_a')), 'referral',
  'the case the card became comes by referral');

-- ---------- The thanks after the money ----------

update core.people set phone = '62999990603', uf = 'GO' where id = tests.id('maria');
update ref.settings set value = '{"daily_max": 300, "from_hour": 0, "until_hour": 24, "again_days": 7}'::jsonb
where key = 'notices';
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_a', id);
insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('party_a'), 'adult');
update cases.cases set stage = 'filed' where id = tests.id('case_a');
select tests.sign_in(tests.id('lawyer_a'));
select tests.keep('fact_a', api.fact_received(tests.id('lawsuit_a'), null, current_setting('tests.today')::date - 2,
  1000000));
select tests.sign_out();
select tests.keep('release_a', worker.fin_release_received(tests.id('fact_a')));
select worker.fin_split_save(tests.id('release_a'), 'repasse-v1', jsonb_build_array(jsonb_build_object(
  'partyId', tests.id('party_a'), 'minor', false, 'grossCents', 1000000, 'feesCents', 0, 'costsCents', 0,
  'held', '[]'::jsonb, 'payableCents', 1000000)), current_setting('tests.today')::date + 5);
select tests.keep('share_a', (select id from fin.shares where release_id = tests.id('release_a')));
update fin.shares set status = 'paid', paid_on = current_setting('tests.today')::date where id = tests.id('share_a');
select tests.sign_in(tests.id('person_a'));
select api.web_risk_accept(true);
select tests.sign_out();
select set_config('app.actor', '', true);
delete from ops.jobs where kind = 'msg.client_notice';

select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.referral_ask'),
  0, 'nothing thanks a client before they confirm their money');
select lives_ok(format('select api.link_money_confirm(%L, %L)', current_setting('tests.link')::jsonb ->> 'token',
  tests.id('share_a')), 'the client confirms on their link that the money arrived');
select set_config('app.actor', '', true);
select is((select count(*)::int from ops.jobs where kind = 'msg.client_notice' and key = tests.id('case_a')::text
           and state = 'queued'), 1, 'which asks the case''s notices again');
select results_eq($$ select kind, occurrence, person_id, wa_id from private.notice_candidates(tests.id('case_a'))
                     where kind = 'notice.referral_ask' $$,
  $$ values ('notice.referral_ask', '', tests.id('maria'), '5562999990603') $$,
  'the thanks is owed to the client who confirmed');

update core.people set marketing_off_at = now(), marketing_off_how = 'phone' where id = tests.id('maria');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.referral_ask'),
  0, 'never to who said no to the firm''s marketing');
update core.people set marketing_off_at = null, marketing_off_how = null where id = tests.id('maria');
insert into msg.conversations (org_id, number_id, wa_id, person_id, holder, held_by)
values (tests.id('firm_a'), tests.id('number_a'), '5562999990603', tests.id('maria'), 'person', tests.id('person_a'))
returning tests.keep('conv_maria', id);
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.referral_ask'),
  0, 'nor while a person of the firm holds their conversation');
update msg.conversations set holder = 'onejur', held_by = null where id = tests.id('conv_maria');
update fin.shares set client_confirmed_at = now() - interval '25 hours' where id = tests.id('share_a');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.referral_ask'),
  0, 'nor after the 24 hours that follow the confirmation');
update fin.shares set client_confirmed_at = now() - interval '1 minute' where id = tests.id('share_a');
update cases.cases set stage = 'closed' where id = tests.id('case_a');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.referral_ask'),
  1, 'a case closed meanwhile still owes it');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind <> 'notice.referral_ask'),
  0, 'and nothing else');
select is(jsonb_array_length(worker.client_notice_target(tests.id('case_a')) -> 'items'), 1, 'it may go now');
select is(worker.client_notice_write(tests.id('case_a'), jsonb_build_array(jsonb_build_object(
  'kind', 'notice.referral_ask', 'occurrence', '', 'person_id', tests.id('maria'),
  'body', 'Olá, Maria. O escritório agradece a sua confiança.')), null), 1, 'it goes to the outbox');
select results_eq($$ select m.author, m.body from msg.messages m join msg.conversations c on c.id = m.conversation_id
                     where c.wa_id = '5562999990603' and m.direction = 'out' $$,
  $$ values ('onejur', 'Olá, Maria. O escritório agradece a sua confiança.') $$,
  'as OneJur''s message in the client''s conversation');
update fin.shares set client_confirmed_at = now() where id = tests.id('share_a');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.referral_ask'),
  0, 'once per case: a second confirmation owes nothing');
select is((select count(*)::int from ops.outbound_notices where kind = 'notice.referral_ask' and org_id = tests.id('firm_b')),
  0, 'another firm is told nothing');

-- ---------- Erasing the person ----------

update msg.conversations set person_id = tests.id('maria') where id = tests.id('conv');
update mkt.funnel_cards set person_id = tests.id('maria') where id = tests.id('card');
select private.person_forget(tests.id('firm_a'), tests.id('maria'), tests.id('person_a'));
select results_eq($$ select referred_by, referred_at is not null from msg.conversation_flow
                     where conversation_id = tests.id('conv') $$,
  $$ values (null::text, true) $$, 'erasing the person takes the name of who referred them, and the instant stays');
select results_eq($$ select origin, origin_detail from mkt.funnel_cards where id = tests.id('card') $$,
  $$ values ('referral', null::text) $$, 'and from the card, whose origin stays');

-- ---------- The reading in force ----------

select is((select version from ai.prompt_versions where task = 'atendimento.assunto' and module_key is null and is_active),
  4, 'the reading of the subject in force reads who referred the firm');

select * from finish();
