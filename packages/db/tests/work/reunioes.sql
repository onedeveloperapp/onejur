-- A meeting with a lawyer in the conversation (docs/PLANO.md F4; parity AT-032), with two firms: the turn reads the
-- lawyer and the free times to offer; an offer that stops the case opens its pause, which holds the asks of the process
-- notices; the client's choice books it, a time taken meanwhile does not; the reminder is due a day before and goes
-- only inside the 24 hours; once the meeting began a lawyer says how the case goes on, and "seguir" ends the pause while
-- "faltou" offers new times; the line of attention waits until then; calling off keeps the pause and calls a person;
-- nothing crosses firms.
select plan(22);

select tests.two_firms();
select tests.keep('lawyer', tests.person('advogado.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a') and role = 'author'));
update core.people set phone = '62999990001' where id = tests.id('maria');
update cases.cases set responsible_id = tests.id('lawyer') where id = tests.id('case_a');
-- Every day, all day: the lawyer always has a free time an hour from now.
insert into work.meeting_settings (org_id, user_id, minutes, gap) values (tests.id('firm_a'), tests.id('lawyer'), 30, 0);
insert into work.meeting_hours (org_id, user_id, weekday, starts, ends)
select tests.id('firm_a'), tests.id('lawyer'), d, '00:00', '23:59' from generate_series(0, 6) d;
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'contactName', 'Maria',
  'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Quero falar com o advogado antes de assinar.')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));
update msg.conversations set person_id = tests.id('maria') where id = tests.id('conv');

-- ---------- The offer ----------

select is((worker.turn_target(tests.id('conv')) #>> '{meeting,offer,lawyer_id}')::uuid, tests.id('lawyer'),
  'the turn reads the lawyer who answers for the case');
select is(jsonb_array_length(worker.turn_target(tests.id('conv')) #> '{meeting,offer,times}'), 3, 'and three free times');
select set_config('tests.times', (worker.turn_target(tests.id('conv')) #> '{meeting,offer,times}')::text, false);
select is(worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'case', 'reply', 'Estes horários.',
  'reply_mode', 'send', 'meeting', jsonb_build_object('act', 'offer', 'case_id', tests.id('case_a'),
  'lawyer_id', tests.id('lawyer'), 'times', current_setting('tests.times')::jsonb, 'blocks', true,
  'subject', 'antes de assinar')), null) ->> 'done', 'applied', 'the offer is applied');
select results_eq($$ select status, blocks, jsonb_array_length(offered) from work.client_meetings $$,
  $$ values ('offered', true, 3) $$, 'the meeting waits for the client''s choice');
select is((select count(*)::int from cases.case_pauses where case_id = tests.id('case_a') and ended_at is null), 1,
  'and the case is stopped until it');
insert into cases.needs (org_id, case_id, key, kind, state, reason)
values (tests.id('firm_a'), tests.id('case_a'), 'rg_pausa', 'identity', 'refused', 'a foto está cortada');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind like 'notice.document%'), 0,
  'a stopped case asks the client nothing');
delete from cases.needs where key = 'rg_pausa';
select is(worker.turn_target(tests.id('conv')) #>> '{meeting,open,status}', 'offered', 'the next turn reads the ask');

-- ---------- The choice ----------

select tests.keep('meeting', (select id from work.client_meetings));
-- Another meeting of the lawyer takes the first time meanwhile.
insert into work.client_meetings (org_id, conversation_id, lawyer_id, status, starts_at, ends_at, mode)
values (tests.id('firm_a'), tests.id('conv'), tests.id('lawyer'), 'scheduled',
        (current_setting('tests.times')::jsonb #>> '{0,inicio}')::timestamptz,
        (current_setting('tests.times')::jsonb #>> '{0,fim}')::timestamptz, 'call');
select tests.keep('other', (select id from work.client_meetings where status = 'scheduled'));
select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'case', 'reply', 'Marcado.', 'reply_mode', 'send',
  'meeting', jsonb_build_object('act', 'book', 'meeting_id', tests.id('meeting'),
  'starts_at', current_setting('tests.times')::jsonb #>> '{0,inicio}', 'fallback', 'Combine outro horário.')), null);
select results_eq($$ select (select status from work.client_meetings where id = tests.id('meeting')),
                            (select waits_reason from msg.conversation_flow where conversation_id = tests.id('conv')) $$,
  $$ values ('offered', 'Combine outro horário.') $$, 'a time taken meanwhile is not booked, and a person is called');
delete from work.client_meetings where id = tests.id('other');
select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'case', 'reply', 'Marcado.', 'reply_mode', 'send',
  'meeting', jsonb_build_object('act', 'book', 'meeting_id', tests.id('meeting'),
  'starts_at', current_setting('tests.times')::jsonb #>> '{1,inicio}', 'fallback', 'Combine outro horário.')), null);
select results_eq($$ select status, mode, starts_at = (current_setting('tests.times')::jsonb #>> '{1,inicio}')::timestamptz
                     from work.client_meetings where id = tests.id('meeting') $$,
  $$ values ('scheduled', 'call', true) $$, 'the client''s choice books it, with the lawyer''s way');
select is((select count(*)::int from ops.jobs where kind = 'msg.meeting_reminder' and key = tests.id('meeting')::text), 0,
  'a meeting less than a day away gets no reminder: its confirmation was just said');
update work.client_meetings set starts_at = now() + interval '3 days', ends_at = now() + interval '3 days 30 minutes'
where id = tests.id('meeting');
select worker.reconcile_meeting_reminder();
select ok((select run_at from ops.jobs where kind = 'msg.meeting_reminder' and key = tests.id('meeting')::text)
          between now() + interval '47 hours' and now() + interval '49 hours',
  'one booked further ahead is reminded a day before it begins');
select is(worker.meeting_word_write(tests.id('meeting'), 'reminder', 'Lembrete.', null), 'sent',
  'inside the 24 hours the reminder goes');
select is(worker.meeting_word_write(tests.id('meeting'), 'reminder', 'Lembrete.', null), 'not_sent', 'once');

-- ---------- After the meeting ----------

select tests.sign_in(tests.id('lawyer'));
select throws_ok(format('select api.meeting_decide(%L, %L)', tests.id('meeting'), 'seguir'), '22023', 'meeting_not_held',
  'nobody decides before the meeting');
select tests.sign_out();
update work.client_meetings set starts_at = now() - interval '3 days', ends_at = now() - interval '3 days' + interval '30 minutes'
where id = tests.id('meeting');
select ok(exists (select 1 from private.attention_meeting_undecided() a where a.subject_id = tests.id('meeting')::text
                  and a.for_user = tests.id('lawyer') and a.shows_from < now()),
  'a meeting held with no decision waits for its lawyer from the end of the day after');
select tests.sign_in(tests.id('lawyer'));
select is(api.case_meetings(tests.id('case_a')) #>> '{meetings,0,held}', 'true', 'the case page says it was held');
select ok(api.meeting_decide(tests.id('meeting'), 'faltou') is not null, 'the client did not come: new times are offered');
select results_eq($$ select status, blocks from work.client_meetings where id <> tests.id('meeting') $$,
  $$ values ('offered', true) $$, 'a new ask, still stopping the case');
select tests.keep('again', (select id from work.client_meetings where status = 'offered'));
select is((select meeting_id from cases.case_pauses where case_id = tests.id('case_a') and ended_at is null),
  tests.id('again'), 'the pause carried to it');
select tests.sign_out();
select is(worker.meeting_word_target(tests.id('again'), 'offer') ->> 'previous', 'faltou',
  'and the client is told the meeting did not happen');

-- ---------- Calling it off, and nothing crosses firms ----------

select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'case', 'reply', 'Desmarquei.', 'reply_mode', 'send',
  'meeting', jsonb_build_object('act', 'cancel', 'meeting_id', tests.id('again'),
  'call_team', 'A pessoa desmarcou, e o caso segue parado.')), null);
select results_eq($$ select (select status from work.client_meetings where id = tests.id('again')),
                            (select count(*)::int from cases.case_pauses where ended_at is null) $$,
  $$ values ('cancelled', 1) $$, 'calling it off keeps the case stopped for a lawyer to say how it goes on');
select tests.sign_in(tests.id('person_b'));
select is(api.case_meetings(tests.id('case_a')), null, 'another firm reads nothing of a case''s meetings');
select tests.sign_out();

select * from finish();
