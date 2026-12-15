-- The hearings and the sessions of judgment (docs/PLANO.md F6, pronto 6; parity TB-049 to TB-057), with two firms: a
-- hearing a publication marks is registered in the court's zone with the lawsuit's lawyer going, as OneJur's choice;
-- the client is told it, the day before and what it gave (never the settlement's value); a person changes who goes
-- (someone of the firm's list); the result with a settlement opens the deadline of its payment; a session's limit to
-- register for oral argument waits for the lawyer's word; nothing crosses firms.
select plan(18);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, ack_user,
  read_status)
values (tests.id('firm_a'), 'hash-aud', 'TJGO', '00000018820998090001', current_date, 'Intimação',
  'Designo audiência de conciliação para o dia 10/03/2099, às 14:00, por videoconferência.', tests.id('lawsuit'),
  tests.id('case_a'), tests.id('person_a'), 'reading')
returning tests.keep('pub', id);

select is(worker.publication_read_save(tests.id('pub'), jsonb_build_object(
  'triage', jsonb_build_object('categoria', 'audiencia', 'certeza', 'alta', 'resumo', 'Audiência', 'urgente', false),
  'hearing', jsonb_build_object('accepted', jsonb_build_object('day', '2099-03-10', 'time', '14:00',
    'kind', 'conciliacao', 'mode', 'videoconferencia', 'link', 'https://sala.exemplo.jus.br/abc')),
  'runs', '[]'::jsonb)), 'triaged', 'a hearing publication OneJur is sure of is triaged');
select tests.keep('hearing', (select id from lawsuits.hearings where publication_id = tests.id('pub')));
select results_eq($$ select kind, mode, attendee_user, attendee_alone, origin,
                            to_char(starts_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI')
                     from lawsuits.hearings where id = tests.id('hearing') $$,
  $$ values ('conciliacao', 'videoconferencia', tests.id('person_a'), true, 'publication', '2099-03-10 14:00') $$,
  'the hearing the rule accepted is registered in the court''s zone, the lawsuit''s lawyer going as OneJur''s choice');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.hearing'), 1,
  'the client is told the hearing');
select is((select (due_at > now())::text from private.notice_candidates(tests.id('case_a'))
            where kind = 'notice.hearing_soon'), 'true', 'and again the day before');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.hearing_no_result'
            and subject_id = tests.id('hearing')::text), 1, 'its result is waited for after it');

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.hearing_attendee(tests.id('hearing'), null, null,
  '{"name": "Paulo Audiencista Teste", "phone": "62988887777"}'::jsonb) $$, 'someone of no account in OneJur goes');
select tests.sign_out();
select results_eq($$ select h.attendee_user, c.name, c.phone, h.attendee_alone from lawsuits.hearings h
                     join lawsuits.hearing_contacts c on c.id = h.attendee_contact where h.id = tests.id('hearing') $$,
  $$ values (null::uuid, 'Paulo Audiencista Teste', '5562988887777', false) $$, 'and joins the firm''s list');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.hearing_result(tests.id('hearing'), '{"result": "acordo"}'::jsonb) $$, '22023',
  'hearing_not_yet', 'what a hearing gave is said only after it');
select tests.sign_out();

update lawsuits.hearings set starts_at = now() - interval '3 hours' where id = tests.id('hearing');
-- 15 days after the hearing's own day in Brasília, which is yesterday when the suite runs before 03:00.
select set_config('tests.due', (select ((h.starts_at at time zone 'America/Sao_Paulo')::date + 15)::text
                                from lawsuits.hearings h where h.id = tests.id('hearing')), false);
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.hearing_result(tests.id('hearing'), jsonb_build_object('result', 'acordo',
  'settlement_cents', 500000, 'settlement_due_on', current_setting('tests.due'))) $$, 'held with a settlement');
select tests.sign_out();
select results_eq($$ select act, days, counting, origin from lawsuits.deadlines where lawsuit_id = tests.id('lawsuit') $$,
  $$ values ('pagamento_acordo', 15, 'calendar', 'hearing') $$, 'the payment of the settlement becomes a deadline');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.hearing_no_result'), 0,
  'nothing waits for its result any more');
select results_eq($$ select params ->> 'result', params ? 'cents' from private.notice_candidates(tests.id('case_a'))
                     where kind = 'notice.hearing_outcome' $$,
  $$ values ('acordo', false) $$, 'the client hears what it gave, never the value');

select tests.sign_in(tests.id('person_a'));
select tests.keep('session', api.session_save(tests.id('lawsuit'),
  '{"session_kind": "virtual", "day": "2099-04-20", "hour": "09:00"}'::jsonb));
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.session_limit' and key = tests.id('session')::text),
  1, 'a session''s limit is counted by the worker');
select ok(worker.session_limit_target(tests.id('session')) -> 'rule' is not null, 'with the court''s rule');
select is(worker.session_limit_saved(tests.id('session'), '{"on": "2099-04-17", "hour": "18:00", "basis": "Regimento"}'::jsonb,
  null), 'counted', 'the limit is kept');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.session_limit'
            and subject_id = tests.id('session')::text), 1, 'and waits for the lawyer''s word');
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.session_oral(tests.id('session'), 'registered') $$, 'the registration was made');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.hearing_result(tests.id('hearing'), '{"result": "sem_acordo"}'::jsonb) $$, 'P0002',
  'hearing_not_found', 'another firm reaches nothing of it');
select tests.sign_out();
