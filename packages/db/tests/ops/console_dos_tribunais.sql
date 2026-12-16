-- The operator's consoles of the courts and of the forensic calendar (docs/PLANO.md F6; parity TB-108, TB-109,
-- TB-015a), with two firms: read and written by the operator at aal2 alone; the console counts the firms' DJEN capture,
-- never their content; a calendar day is written, read and taken out; a way with no rule read is refused; a learned
-- path is retired; the calendars owed by courts with lawsuits in course are listed and told to the operator once a
-- week (TB-A05); a day written counts again the deadlines that read it, and no other (TB-006).
select plan(21);

select tests.two_firms();
select tests.operator();
create temp table kept (k text primary key, v jsonb);
grant select, insert on kept to public;
insert into core.bar_registrations (user_id, uf, number) values (tests.id('person_a'), 'GO', '12345')
returning tests.keep('oab', id);
insert into lawsuits.djen_reads (registration_id, org_id, last_at) values (tests.id('oab'), tests.id('firm_a'),
  now() - interval '3 days');

select tests.as_operator('aal1');
select throws_ok($$ select admin.courts_console() $$, '42501', 'not_operator', 'the console asks for the second factor');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.courts_console() $$, '42501', null, 'a person of a firm reads no console');
select tests.sign_out();

select tests.as_operator();
insert into kept select 'console', admin.courts_console();
insert into kept select 'day', to_jsonb(admin.calendar_day_save('TJGO', '2099-12-24', 'closed', 'Véspera de Natal'));
insert into kept select 'days', admin.calendar_days('TJGO', 2099);
select tests.sign_out();
select is((select (v -> 'capture' ->> 'late')::int from kept where k = 'console'), 1, 'a late reading is counted');
select ok((select v::text from kept where k = 'console') !~ 'Maria', 'and nothing of a firm''s content is read');
select is((select jsonb_array_length(v -> 'courts') > 0 from kept where k = 'console'), true, 'each state court');
select is((select v -> 'days' -> 0 ->> 'label' from kept where k = 'days'), 'Véspera de Natal', 'a day is written');

select tests.as_operator();
select lives_ok($$ select admin.calendar_day_remove((select (v #>> '{}')::uuid from kept where k = 'day')) $$,
  'and taken out');
select throws_ok($$ select admin.calendar_day_save('TJGO', '2099-12-25', 'aberto', 'Natal') $$, '22023', 'day_invalid',
  'a day of no kind is refused');
select throws_ok($$ select admin.screen_system_save('eproc-tjrj', array['browser'], null, null, false) $$, '22023',
  'ways_invalid', 'a way with no rule read is refused');
select lives_ok($$ select admin.screen_system_save('projudi-tjgo', array['extension'],
  'Resolução TJGO 59/2016, art. 11', '2026-11-20', false) $$, 'the operator sets the ways with the rule');
select tests.sign_out();
select is((select ways from ref.screen_systems where key = 'projudi-tjgo'), array['extension'], 'kept');

-- ---------- The calendars owed (TB-A05) ----------
-- Four courts with their seeded years taken out, so the test reads only its own: TJAC with a lawsuit in course of a
-- firm, TJBA with both years checked, TJAM with its lawsuit closed, TJAP with a lawsuit of a test firm.
delete from ref.calendar_years where court in ('TJAC', 'TJBA', 'TJAM', 'TJAP');
insert into kept select 'year', to_jsonb(extract(year from private.brasilia_today())::int);
insert into cases.cases (org_id, number, origin, opened_by)
values (tests.id('firm_a'), 901, 'hand', tests.id('person_a')) returning tests.keep('case_a', id);
insert into cases.cases (org_id, number, origin, opened_by)
values (tests.id('firm_b'), 901, 'hand', tests.id('person_b')) returning tests.keep('case_b', id);
insert into lawsuits.lawsuits (org_id, case_id, court, kind, origin, status) values
  (tests.id('firm_a'), tests.id('case_a'), 'TJAC', 'juizado', 'plan', 'planned'),
  (tests.id('firm_a'), tests.id('case_a'), 'TJBA', 'juizado', 'plan', 'planned'),
  (tests.id('firm_b'), tests.id('case_b'), 'TJAP', 'juizado', 'plan', 'planned');
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000011120998040001', 'TJAM', 'juizado', 'import', 'closed');
insert into ref.calendar_years (court, year, checked_on, source_url)
select 'TJBA', y, private.brasilia_today(), 'https://www.tjba.jus.br/'
from generate_series((select v::int from kept where k = 'year'), (select v::int from kept where k = 'year') + 1) y;
insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
values (tests.id('firm_b'), 'cortesia', 'courtesy', '{}'::jsonb, now())
on conflict (org_id) do update set test_since = now();

insert into ref.settings (key, value) values ('calendar_next_month', '1'::jsonb)
on conflict (key) do update set value = excluded.value;
select is((select array_agg(o.year order by o.year) from private.calendars_owed() o where o.court = 'TJAC'),
  array[(select v::int from kept where k = 'year'), (select v::int from kept where k = 'year') + 1],
  'a court with a lawsuit in course owes this year and, from the month set, the next');
update ref.settings set value = '13'::jsonb where key = 'calendar_next_month';
select is((select array_agg(o.year order by o.year) from private.calendars_owed() o where o.court = 'TJAC'),
  array[(select v::int from kept where k = 'year')], 'before that month, this year alone');
select is((select count(*)::int from private.calendars_owed() o where o.court in ('TJBA', 'TJAM', 'TJAP')), 0,
  'a checked year, a closed lawsuit and a test firm owe nothing');

select worker.health_check();
select worker.health_check();
select is((select array_agg(a.count) from ops.alerts a
           where a.kind = 'calendar_missing' and a.key = 'TJAC ' || (select v #>> '{}' from kept where k = 'year')),
  array[1], 'the operator is told once, not at every look of the week');
select is((select a.code from ops.alerts a where a.kind = 'calendar_missing'), '1', 'with the lawsuits in course');

select tests.as_operator();
insert into kept select 'console2', admin.courts_console();
select tests.sign_out();
select is((select v -> 'owed' from kept where k = 'console2'),
  jsonb_build_array(jsonb_build_object('court', 'TJAC', 'year', (select v::int from kept where k = 'year'),
                                       'lawsuits', 1)),
  'and the console lists it');

-- ---------- A day written counts again the deadlines that read it (TB-006) ----------
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
                                confirmed_on)
select tests.id('firm_a'), l.id, tests.id('case_a'), 'Recurso inominado', 10, 'day', '2099-03-02', 'person', 'open',
       '2099-03-16', '2099-03-16'
from lawsuits.lawsuits l where l.court = 'TJAC' returning tests.keep('deadline', id);
delete from ops.jobs where kind = 'lawsuits.deadline_count';
insert into ref.calendar_days (court, day, kind, label) values ('TJBA', '2099-03-05', 'closed', 'Outro tribunal');
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.deadline_count'), 0,
  'a day of another court counts nothing again');
insert into ref.calendar_days (court, day, kind, label) values ('TJAC', '2099-03-05', 'closed', 'Feriado de teste');
select is((select key from ops.jobs where kind = 'lawsuits.deadline_count'), tests.id('deadline')::text,
  'a day of its court inside its count counts the open deadline again');

-- ---------- The calendars read on 2026-12-15 ----------
select ok((select checked_on is not null from ref.calendar_years where court = 'TJSP' and year = 2027),
  'the TJSP 2027 read in its own act is checked');
select ok((select checked_on is null from ref.calendar_years where court = 'TJGO' and year = 2027),
  'the TJGO 2027 the court has not published stays unchecked, with its fixed days');

select * from finish();
