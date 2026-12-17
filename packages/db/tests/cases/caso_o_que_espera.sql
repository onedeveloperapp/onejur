-- What the top of a case reads since caso-v2 (the review of 2026-12-17: caso-1, caso-4, caso-5, caso-10), with two
-- firms: whether OneJur writes the client's link on the firm's WhatsApp, or why not; what the lawsuits in court ask
-- (a publication's awareness, an open deadline, a hearing with nobody going, a client a hearing's notice cannot
-- reach); where the filing stands; the fold and the filing asking the case's state at once; the top saying since when
-- it updates; and nothing across firms.
select plan(24);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source)
values (tests.id('firm_a'), 'Consumidor', 'person'), (tests.id('firm_b'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909", "phone": "(62) 99999-0000"}'::jsonb, null, null)
  ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João de Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

-- ---------- The client's link: OneJur's, or the firm's with why ----------

select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,by_one}', 'no_whatsapp',
  'with no WhatsApp connected, the firm sends the link');
insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
values (tests.id('firm_a'), 'simulator', 'sim-caso-espera-a', '5562900000301');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,by_one}', 'on_message',
  'with the firm''s WhatsApp, OneJur writes the link once the client writes');
insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'send_client_link', 'approval');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,link,by_one}', 'by_person',
  'where the firm asks a person to send it, the firm sends it');
delete from ai.firm_autonomy where org_id = tests.id('firm_a') and decision = 'send_client_link';
select is(worker.case_facts(tests.id('case_b')) #>> '{facts,link,by_one}', 'no_whatsapp',
  'firm A''s WhatsApp is nothing of firm B''s case');
insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
values (tests.id('firm_b'), 'simulator', 'sim-caso-espera-b', '5562900000302');
select is(worker.case_facts(tests.id('case_b')) #>> '{facts,link,by_one}', 'no_phone',
  'a client with no phone gets the link from the firm');

-- ---------- What the lawsuits in court ask ----------

insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_a', id);
update cases.cases set stage = 'filed' where id = tests.id('case_a');
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, ack_owed)
values (tests.id('firm_a'), 'hash-caso-espera-1', 'TJGO', '00000018820998090001', current_date, 'Intimação',
        'Texto de teste.', tests.id('lawsuit_a'), tests.id('case_a'), true);
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
  confirmed_on)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'Réplica', 15, 'day', current_date - 10,
        'person', 'open', current_date + 4, current_date + 4);
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, origin)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'conciliacao', now() + interval '3 days', 'person');
select results_eq(
  $$ select (f #>> '{facts,court,ack_owed}')::int, (f #>> '{facts,court,open}')::int,
            (f #>> '{facts,court,next_due}')::date, (f #>> '{facts,court,no_attendee}')::int,
            (f #>> '{facts,court,unreported}')::int, f #>> '{facts,court,next_hearing}' is not null
     from worker.case_facts(tests.id('case_a')) f $$,
  $$ values (1, 1, current_date + 4, 1, 0, true) $$,
  'the facts count the awareness owed, the open deadline with its day and the hearing with nobody going'
);
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,court,unnotified}')::int, 1,
  'a hearing whose notice cannot reach the client (WhatsApp Web''s risk not accepted) is counted');
select tests.sign_in(tests.id('person_a'));
select is(api.case_court(tests.id('case_a')) #>> '{hearings,0,unnotified}', 'risk_not_accepted',
  'the hearing on the case says why its notice cannot reach the client');
select tests.sign_out();
insert into msg.web_risks (org_id, accepted_by, version) values (tests.id('firm_a'), tests.id('person_a'), '2026-12-17');
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,court,unnotified}')::int, 0,
  'and once the notice can go, no more');
select is((worker.case_facts(tests.id('case_b')) #>> '{facts,court,ack_owed}')::int, 0,
  'firm B''s case counts nothing of firm A''s lawsuit');

-- ---------- The court's side of the way (caso-v3) ----------

select is(worker.case_facts(tests.id('case_a')) #> '{facts,court,held_at}', 'null'::jsonb,
  'no hearing held yet: the case is at the hearing');
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, origin, status, result)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'una', now() - interval '20 days', 'person',
        'held', 'sem_acordo');
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, category,
  triaged_by, triaged_at, judgment)
values (tests.id('firm_a'), 'hash-caso-espera-sentenca', 'TJGO', '00000018820998090001', current_date - 5, 'Intimação',
        'Texto de teste.', tests.id('lawsuit_a'), tests.id('case_a'), 'decisao', 'person', now(), true),
       (tests.id('firm_a'), 'hash-caso-espera-pagamento', 'TJGO', '00000018820998090001', current_date - 1, 'Intimação',
        'Texto de teste.', tests.id('lawsuit_a'), tests.id('case_a'), 'pagamento', 'person', now(), null);
select results_eq(
  $$ select (f #>> '{facts,court,held_at}')::timestamptz < now(),
            (f #>> '{facts,court,decided_at}')::timestamptz,
            (f #>> '{facts,court,paid_at}')::timestamptz
     from worker.case_facts(tests.id('case_a')) f $$,
  $$ values (true, (current_date - 5)::timestamp at time zone 'America/Sao_Paulo',
             (current_date - 1)::timestamp at time zone 'America/Sao_Paulo') $$,
  'the facts read the hearing held, the judgment and the payment published, each day at midnight in Brasília'
);
select is(worker.case_facts(tests.id('case_b')) #> '{facts,court,decided_at}', 'null'::jsonb,
  'firm B''s case reads nothing of firm A''s judgment');

-- ---------- The fold asks the state of a case whose facts moved ----------

delete from ops.jobs where kind = 'cases.state';
select ok(worker.fold_marks() >= 1, 'the fold folds the firm');
select is((select count(*)::int from ops.jobs where kind = 'cases.state' and key = tests.id('case_a')::text
           and state = 'queued'), 1, 'and asks the state of the case whose facts moved, at once');
select tests.sign_in(tests.id('person_a'));
select ok((select updating_since is not null from api.case_top(tests.id('case_a'))),
  'the top says since when it updates');
select tests.sign_out();
delete from ops.jobs where kind = 'cases.state';
select ok(worker.case_state_save(tests.id('case_a'), jsonb_build_object('holder', 'court', 'why', 'in_court',
  'step', 'hearing', 'stepSince', '2099-01-01', 'stagnantAfter', null, 'nextChangeAt', null, 'flags', '[]'::jsonb,
  'lines', '[]'::jsonb, 'tabMarks', '{}'::jsonb, 'ruleVersion', 'caso-v2'),
  (worker.case_facts(tests.id('case_a')) ->> 'rev')::bigint), 'the worker saves the state');
select worker.fold_marks();
select is((select count(*)::int from ops.jobs where kind = 'cases.state'), 0,
  'its own top moving asks nothing again');

-- ---------- The filing: the package and its newest filing ----------

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(),
        'Empresa Exemplo Ltda.')
returning tests.keep('planned_a', id);
insert into lawsuits.pieces (org_id, lawsuit_id, case_id, kind, status, version)
values (tests.id('firm_a'), tests.id('planned_a'), tests.id('case_a'), 'peticao', 'issued', 1);
select results_eq(
  $$ select (f #>> '{facts,filing,to_request}')::int, (f #>> '{facts,filing,alone}')::boolean
     from worker.case_facts(tests.id('case_a')) f $$,
  $$ values (1, true) $$,
  'an issued petition with no package yet: OneJur asks it alone where the firm lets it'
);
insert into filing.packages (org_id, lawsuit_id, case_id, system, status)
values (tests.id('firm_a'), tests.id('planned_a'), tests.id('case_a'), 'projudi', 'building')
returning tests.keep('package_a', id);
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,filing,building}')::int, 1, 'a package being built');
delete from ops.jobs where kind = 'cases.state';
insert into filing.submissions (org_id, package_id, lawsuit_id, channel, state)
values (tests.id('firm_a'), tests.id('package_a'), tests.id('planned_a'), 'extension', 'unknown')
returning tests.keep('submission_a', id);
select is((select count(*)::int from ops.jobs where kind = 'cases.state' and key = tests.id('case_a')::text), 1,
  'a filing that moves asks its case''s state, which no mark of its own would');
select tests.sign_in(tests.id('person_a'));
select is((select f #>> '{sending,state}' from jsonb_array_elements(api.case_court(tests.id('case_a')) -> 'filing') f
           where f ->> 'lawsuit_id' = tests.id('planned_a')::text), 'unknown',
  'the filing card reads the newest filing of the package');
select tests.sign_out();
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,filing,unknown}')::int, 1,
  'a filing whose answer was not read waits for the lawyer to check the court');
update filing.submissions set state = 'filed' where id = tests.id('submission_a');
select is((worker.case_facts(tests.id('case_a')) #>> '{facts,filing,unknown}')::int, 0, 'and once filed, no more');

select * from finish();
