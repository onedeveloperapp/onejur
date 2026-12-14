-- The open deadlines of the previous system (docs/PLANO.md F6; parity TB-044), with two firms: what a line is decided
-- by is read only of the firm's own lawsuits; a spreadsheet brought writes each line as the rule decided it (to the
-- queue, counted from its start or on the previous system's day; already in it; past; refused) and counts every line
-- to who brought it; a deadline brought keeps the old day, waits by the earlier of the two, is never confirmed by
-- OneJur alone, says the deadline it may repeat and is confirmed on the old day with one act; nothing crosses firms.
select plan(30);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_b'), 'Consumidor', 'person');
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_b'), tests.id('case_b'), '00000027720998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit_b', id);
-- A deadline the firm already keeps on the lawsuit, OneJur's own.
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, counting, trigger, start_on, origin,
                                status, due_on, confirmed_on)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'replica', 'Réplica à contestação', 15,
        'business', 'day', '2099-03-02', 'person', 'open', '2099-03-23', '2099-03-23')
returning tests.keep('kept', id);

select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.deadline_import_context(array['00000018820998090001', '00000027720998090001'])
  -> 'lawsuits'), 1, 'a line is decided only by the firm''s own lawsuits');
select results_eq($$ select l ->> 'id', l -> 'open' -> 0 ->> 'id', l -> 'open' -> 0 ->> 'day',
                            (l -> 'open' -> 0 ->> 'brought')::boolean
                     from jsonb_array_elements(api.deadline_import_context(array['00000018820998090001'])
                            -> 'lawsuits') l $$,
  $$ values (tests.id('lawsuit_a')::text, tests.id('kept')::text, '2099-03-23', false) $$,
  'with its open deadlines and the day each waits by');
select ok(jsonb_array_length(api.deadline_import_context('{}') -> 'acts') > 3, 'and the acts a line''s words may name');

create function pg_temp.line(p_line int, p_outcome text, p_extra jsonb default '{}'::jsonb) returns jsonb
language sql as $$
  select jsonb_build_object('line', p_line, 'outcome', p_outcome, 'cnj', '00000018820998090001',
    'lawsuit', tests.id('lawsuit_a'), 'title', 'Contrarrazões ao recurso inominado', 'due_on', '2099-03-20') || p_extra
$$;

select throws_ok($$ select api.deadline_import_bring('Astrea', 'prazos.xlsx', 'trazidos-v1', jsonb_build_array(
  pg_temp.line(2, 'queued', jsonb_build_object('lawsuit', tests.id('lawsuit_b'), 'cnj', '00000027720998090001')))) $$,
  '22023', 'rows_invalid', 'a line never reaches another firm''s lawsuit');
select tests.keep('batch', (api.deadline_import_bring('Astrea', 'prazos.xlsx', 'trazidos-v1', jsonb_build_array(
  pg_temp.line(2, 'queued', jsonb_build_object('starts_on', '2099-03-02', 'act', 'contrarrazoes_recurso_inominado',
    'count', jsonb_build_object('days', 10, 'counting', 'business'))),
  pg_temp.line(3, 'queued', jsonb_build_object('title', 'Manifestação sobre o laudo', 'due_on', '2099-03-24',
    'act', 'manifestacao', 'repeats', tests.id('kept'))),
  pg_temp.line(4, 'already', jsonb_build_object('title', 'Réplica', 'due_on', '2099-03-23', 'holds', tests.id('kept'))),
  pg_temp.line(5, 'already', jsonb_build_object('same_line', 2)),
  jsonb_build_object('line', 6, 'outcome', 'past', 'cnj', '00000018820998090001', 'title', 'Emenda', 'due_on', '2020-01-10'),
  jsonb_build_object('line', 7, 'outcome', 'refused', 'code', 'not_in_firm', 'cnj', '00000027720998090001',
    'title', 'Recurso', 'due_on', '2099-03-20'),
  jsonb_build_object('line', 8, 'outcome', 'refused', 'code', 'invalid_cnj', 'cnj_text', 'sem número',
    'title', 'Recurso', 'responsible', 'Ana'))) ->> 'batch')::uuid);
select tests.sign_out();
select is(private.deadline_import_counts(tests.id('batch')),
  '{"lines": 7, "queued": 2, "already": 2, "past": 1, "refused": 2}'::jsonb,
  'every line of the spreadsheet is kept and counted to who brought it');
select tests.keep('counted', (select deadline_id from ops.import_rows where batch_id = tests.id('batch') and line = 2));
select tests.keep('old_day', (select deadline_id from ops.import_rows where batch_id = tests.id('batch') and line = 3));

select results_eq($$ select trigger, days, status, previous_due_on, origin, may_repeat from lawsuits.deadlines
                     where id = tests.id('counted') $$,
  $$ values ('day', 10, 'counting', '2099-03-20'::date, 'import', null::uuid) $$,
  'a line with its start and an act of a known term is counted by the rule, keeping the old day');
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.deadline_count' and key = tests.id('counted')::text),
  1, 'its count is asked');
select results_eq($$ select trigger, days, status, due_on, previous_due_on, may_repeat from lawsuits.deadlines
                     where id = tests.id('old_day') $$,
  $$ values ('previous_system', null::int, 'to_confirm', '2099-03-24'::date, '2099-03-24'::date, tests.id('kept')) $$,
  'one with no start waits on the previous system''s own day, and says what it may repeat');
select results_eq($$ select r.deadline_id from ops.import_rows r where r.batch_id = tests.id('batch') and r.line in (4, 5)
                     order by r.line $$,
  $$ values (tests.id('kept')), (tests.id('counted')) $$,
  'a line already in the queue points to the deadline that holds it, an earlier line''s included');
select results_eq($$ select outcome, code, data ->> 'cnj', data ->> 'responsible' from ops.import_rows
                     where batch_id = tests.id('batch') and line in (6, 7, 8) order by line $$,
  $$ values ('past', null::text, '00000018820998090001', null::text),
            ('refused', 'not_in_firm', '00000027720998090001', null::text),
            ('refused', 'invalid_cnj', 'sem número', 'Ana') $$,
  'a line past or left out is kept with why, never as a deadline');
select is((select count(*)::int from lawsuits.deadlines where org_id = tests.id('firm_a') and origin = 'import'), 2,
  'two deadlines are written, no more');
select is((select due_at from ops.attention where kind = 'lawsuits.deadline_confirm'
            and subject_id = tests.id('old_day')::text), '2099-03-24'::timestamptz,
  'the old day waits for who looks after the deadlines');
select is((select detail ->> 'twin' from ops.attention where kind = 'lawsuits.deadline_may_repeat'
            and subject_id = tests.id('old_day')::text), tests.id('kept')::text,
  'and that it may repeat another deadline of the lawsuit is said, never dropped');
select is(worker.attention_reconcile('lawsuits.deadline_may_repeat'), 0, 'the hourly check finds the same line');

select is(worker.deadline_count_target(tests.id('old_day')), null, 'a deadline of the previous system is never counted');
select is(worker.deadline_counted(tests.id('counted'),
  '{"rule": "prazo-v3", "dueOn": "2099-03-17", "assumptions": []}'::jsonb, null, null), 'to_confirm',
  'a deadline brought is never confirmed by OneJur alone, whatever the firm lets it do');
select is((select due_at from ops.attention where kind = 'lawsuits.deadline_confirm'
            and subject_id = tests.id('counted')::text), '2099-03-17'::timestamptz,
  'it waits by the earlier of the rule''s day and the old one');
select is(worker.attention_reconcile('lawsuits.deadline_confirm'), 0, 'and the hourly check finds the same line');

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select r ->> 'previous_due_on', r ->> 'day', r -> 'brought' ->> 'source'
                     from jsonb_array_elements(api.firm_deadlines('confirmar') -> 'items') r
                     where r ->> 'id' = tests.id('counted')::text $$,
  $$ values ('2099-03-20', '2099-03-17', 'Astrea') $$,
  'the list shows the old day beside the count, and the spreadsheet it came in');
select results_eq($$ select r -> 'may_repeat' ->> 'id', (r -> 'may_repeat' ->> 'brought')::boolean
                     from jsonb_array_elements(api.firm_deadlines('proximos') -> 'items') r
                     where r ->> 'id' = tests.id('kept')::text $$,
  $$ values (tests.id('old_day')::text, true) $$, 'the deadline it may repeat says the one brought too');
select throws_ok($$ select api.deadline_recount(tests.id('old_day'), null) $$, '22023', 'deadline_not_counted',
  'a deadline of the previous system is not counted again');
select is(api.deadline_keep_previous(tests.id('counted')), '2099-03-20'::date,
  'who looks after the deadlines confirms the old day with one act');
select lives_ok($$ select api.deadline_keep_previous(tests.id('old_day')) $$, 'and the one never counted');
select throws_ok($$ select api.deadline_keep_previous(tests.id('kept')) $$, '22023', 'deadline_not_brought',
  'a deadline not brought keeps the confirmation of its own');
select tests.sign_out();
select results_eq($$ select status, confirmed_on, confirmed_by, confirm_reason from lawsuits.deadlines
                     where id = tests.id('counted') $$,
  $$ values ('open', '2099-03-20'::date, tests.id('person_a'), null::text) $$, 'the old day is the day kept');
select is((select count(*)::int from ops.attention where subject_id = tests.id('old_day')::text
            and kind in ('lawsuits.deadline_confirm', 'lawsuits.deadline_may_repeat')), 0,
  'once confirmed, nothing about it waits any more');
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select (v ->> 'waiting')::int, jsonb_array_length(v -> 'batches'),
                            (v -> 'batches' -> 0 -> 'counts' ->> 'refused')::int
                     from api.deadline_import_view() v $$,
  $$ values (0, 1, 2) $$, 'the import''s part counts the spreadsheet and what nobody confirmed yet');
select is(jsonb_array_length(api.import_view() -> 'batches'), 0, 'a spreadsheet of deadlines is no portfolio');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.deadline_keep_previous(tests.id('counted')) $$, 'P0002', 'deadline_not_found',
  'another firm confirms nothing of it');
select is(jsonb_array_length(api.deadline_import_view() -> 'batches'), 0, 'nor reads its spreadsheets');
select tests.sign_out();

select * from finish();
