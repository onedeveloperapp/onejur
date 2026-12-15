-- The guide of a hearing (docs/PLANO.md F6; parity TB-051), with two firms: it is due two business days before the
-- hearing, never after it; written once for its day and hour, again if the hearing moves; rung on the bell of who goes
-- and of the lawsuit's lawyers; a reading that failed is kept so.
select plan(8);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, mode, origin)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'conciliacao', now() + interval '30 days',
        'videoconferencia', 'person')
returning tests.keep('far', id);
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, mode, origin)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'conciliacao', now() + interval '1 day',
        'videoconferencia', 'person')
returning tests.keep('near', id);

select is(worker.hearing_brief_target(tests.id('far')), null, 'a hearing a month away has no guide yet');
select is(worker.hearing_brief_target(tests.id('near')) -> 'audiencia' ->> 'tipo', 'conciliacao',
  'one in a day is due, with what the case has');
select is(extract(isodow from private.hearing_brief_due('2099-03-16 14:00-03'::timestamptz)
  at time zone 'America/Sao_Paulo')::int, 4, 'a Monday''s guide is written on the Thursday before');
select is(worker.hearing_brief_saved(tests.id('near'), '{"resumo": "O caso em poucas linhas."}'::jsonb, null, null),
  'written', 'the guide is kept');
select is(worker.hearing_brief_target(tests.id('near')), null, 'once for its day and hour');
select is((select count(*)::int from msg.notifications where source_key like 'hearing_brief:%'
            and user_id = tests.id('person_a')), 1, 'rung on the lawyer''s bell');
-- Moved by two hours, still within its due window at any hour the suite runs.
update lawsuits.hearings set starts_at = starts_at + interval '2 hours' where id = tests.id('near');
select is(worker.hearing_brief_target(tests.id('near')) is not null, true, 'a hearing that moved is written again');
select is(worker.hearing_brief_saved(tests.id('near'), null, null, 'ai_failed'), 'failed', 'a failure is kept so');

select * from finish();
