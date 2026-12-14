-- The operator's consoles of the courts and of the forensic calendar (docs/PLANO.md F6; parity TB-108, TB-109,
-- TB-015a), with two firms: read and written by the operator at aal2 alone; the console counts the firms' DJEN capture,
-- never their content; a calendar day is written, read and taken out; a way with no rule read is refused; a learned
-- path is retired.
select plan(11);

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

select * from finish();
