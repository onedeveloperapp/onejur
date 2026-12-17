-- The publications of the DJEN and the deadlines (docs/PLANO.md F6, prontos 4 and 5; parity TB-023 to TB-046), with
-- two firms: a registration of a person of the firm is read; each communication is kept once by its hash, with its
-- lawsuit; OneJur's reading triages what it is sure of where the firm lets it, owes the acknowledgement and writes the
-- deadline the rule accepted; the deadline is counted and confirmed as the firm lets; a count that moves under a
-- confirmed day sends it to be seen again; a cancelled publication sends its deadline to be seen again; nothing
-- crosses firms.
select plan(29);

select tests.two_firms();
insert into core.bar_registrations (user_id, uf, number) values (tests.id('person_a'), 'GO', '12345')
returning tests.keep('oab_a', id);
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit', id);

select ok(worker.reconcile_djen_capture() >= 1, 'the reading of a registration is due');
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.djen_capture'
            and key = tests.id('oab_a')::text || ':' || tests.id('firm_a')::text), 1, 'once');
select results_eq($$ select t ->> 'uf', t ->> 'number', (t ->> 'until')::date = private.brasilia_today()
                     from worker.djen_capture_target(tests.id('oab_a'), tests.id('firm_a')) t $$,
  $$ values ('GO', '12345', true) $$, 'the worker reads the registration and the days to read');

create function pg_temp.item(p_hash text, p_active boolean default true) returns jsonb language sql as $$
  select jsonb_build_object('hash', p_hash, 'court', 'TJGO', 'cnj', '0000001-88.2099.8.09.0001',
    'availableOn', '2099-03-02', 'kind', 'Intimação', 'documentType', 'Despacho', 'active', p_active,
    'text', 'Intime-se a parte autora para, no prazo de 15 (quinze) dias, manifestar-se sobre a contestação.',
    'parties', '[]'::jsonb, 'lawyers', '[{"uf": "GO", "number": "12345"}]'::jsonb)
$$;

select results_eq($$ select (s ->> 'new')::int, (s ->> 'skipped')::int
                     from worker.djen_capture_save(tests.id('oab_a'), tests.id('firm_a'),
                       jsonb_build_array(pg_temp.item('hash-um'), jsonb_build_object('hash', '', 'court', 'TJGO')),
                       '2099-03-02') s $$,
  $$ values (1, 1) $$, 'a communication is kept, and one with no hash is counted, never guessed');
select is((worker.djen_capture_save(tests.id('oab_a'), tests.id('firm_a'), jsonb_build_array(pg_temp.item('hash-um')),
  '2099-03-02') ->> 'new')::int, 0, 'the same hash is never kept twice');
select tests.keep('pub', (select id from lawsuits.publications where hash = 'hash-um'));
select results_eq($$ select lawsuit_id, case_id, ack_user from lawsuits.publications where id = tests.id('pub') $$,
  $$ values (tests.id('lawsuit'), tests.id('case_a'), tests.id('person_a')) $$,
  'it finds its lawsuit by the number, and owes the acknowledgement to the lawyer it was addressed to');
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.publication_read' and key = tests.id('pub')::text),
  1, 'its reading is asked');
select is(worker.djen_capture_end(tests.id('oab_a'), tests.id('firm_a'), 'done'), 'done', 'the reading ends');

select results_eq($$ select r ->> 'head' = p.body, r -> 'tail' = 'null'::jsonb
                     from lawsuits.publications p, private.publication_row(p) r where p.id = tests.id('pub') $$,
  $$ values (true, true) $$, 'a short text reaches the screen whole, for the server to read it as words');
select results_eq($$ select char_length(r ->> 'head'), r ->> 'head' = left(b, 20000), r ->> 'tail' = right(b, 4000)
                     from lawsuits.publications p,
                          lateral (select '<p>' || repeat('palavra ', 4000) || '</p>' as b) long,
                          private.publication_row(jsonb_populate_record(p, jsonb_build_object('body', long.b))) r
                     where p.id = tests.id('pub') $$,
  $$ values (20000, true, true) $$, 'a long one by a long start and end, never the marks of its first 600 characters alone');
select is(worker.publication_read_target(tests.id('pub')) ->> 'has_lawsuit', 'true', 'the reading reads it');
select is(worker.publication_read_save(tests.id('pub'), jsonb_build_object(
  'triage', jsonb_build_object('categoria', 'prazo', 'certeza', 'alta', 'resumo', 'Manifestação', 'urgente', false),
  'deadline', jsonb_build_object('accepted', jsonb_build_object('days', 15, 'counting', 'business', 'act', 'replica')),
  'runs', '[]'::jsonb)), 'triaged', 'OneJur triages what it is sure of, where the firm lets it');
select results_eq($$ select category, triaged_by, ack_owed from lawsuits.publications where id = tests.id('pub') $$,
  $$ values ('prazo', 'platform', true) $$, 'the triage is OneJur''s and the acknowledgement is owed');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.publication_ack'
            and subject_id = tests.id('pub')::text and for_user = tests.id('person_a')), 1,
  'the lawyer is asked to say they are aware');
select tests.keep('deadline', (select id from lawsuits.deadlines where publication_id = tests.id('pub')));
select results_eq($$ select act, days, status from lawsuits.deadlines where id = tests.id('deadline') $$,
  $$ values ('replica', 15, 'counting') $$, 'the deadline the rule accepted is written, to be counted');

select is(worker.deadline_count_target(tests.id('deadline')) ->> 'court', 'TJGO', 'the count reads the court');
insert into ref.calendar_years (court, year, all_comarcas, checked_on)
values ('TJGO', 2099, true, '2099-01-02'), ('TJGO', 2100, true, null);
select is(worker.deadline_count_target(tests.id('deadline')) -> 'years',
  '[{"year": 2099, "allComarcas": true, "comarcas": [], "checkedOn": "2099-01-02"}]'::jsonb,
  'and only the years checked against the court''s act, so a year its law only forecasts is counted as supposed');
select is(worker.deadline_counted(tests.id('deadline'),
  '{"rule": "prazo-v3", "dueOn": "2099-03-24", "assumptions": []}'::jsonb, '2099-03-20', null), 'confirmed',
  'OneJur confirms the day the rule gave, where the firm lets it');
select results_eq($$ select status, confirmed_on, confirmed_alone, internal_on from lawsuits.deadlines
                     where id = tests.id('deadline') $$,
  $$ values ('open', '2099-03-24'::date, true, '2099-03-20'::date) $$, 'with its internal day');
select is(worker.attention_reconcile('lawsuits.deadline_overdue'), 0,
  'the hourly check finds the line of the open deadline as the command left it');
select is(worker.deadline_counted(tests.id('deadline'),
  '{"rule": "prazo-v3", "dueOn": "2099-03-25", "assumptions": []}'::jsonb, null, null), 'review',
  'a count that moved never moves a confirmed day: it goes to be seen again');
select is((select confirmed_on from lawsuits.deadlines where id = tests.id('deadline')), '2099-03-24'::date,
  'the confirmed day stays');

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.deadline_confirm(tests.id('deadline'), '2099-03-23', null) $$, '22023', 'confirm_reason',
  'another day than the rule''s needs why');
select lives_ok($$ select api.deadline_confirm(tests.id('deadline'), '2099-03-25', null) $$, 'the sócio confirms it');
select lives_ok($$ select api.publication_ack(tests.id('pub')) $$, 'and says they are aware');
select is((api.firm_deadlines('proximos') -> 'counts' ->> 'proximos')::int, 1, 'the firm''s list counts it');
select tests.sign_out();

select is(worker.djen_capture_save(tests.id('oab_a'), tests.id('firm_a'),
  jsonb_build_array(pg_temp.item('hash-um', false)), '2099-03-03') ->> 'new', '0', 'a cancel reaches a kept one');
select results_eq($$ select p.active, d.status, d.review_reason from lawsuits.publications p
                     join lawsuits.deadlines d on d.publication_id = p.id where p.id = tests.id('pub') $$,
  $$ values (false, 'review', 'publication_cancelled') $$,
  'the court cancelled it: its deadline is seen again, never moved');

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.firm_publications('todas') -> 'items'), 0, 'another firm reads nothing of it');
select tests.sign_out();
