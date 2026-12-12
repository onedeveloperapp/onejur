-- Erasing a test firm's data (docs/PLANO.md F1; parity ID-046, OP-043, OP-A14; D44), with two firms: only a firm the
-- operator marked as a test firm, only who decides for it, the word "apagar" checked here; every table declared as
-- test data loses the firm's rows and nothing else; the other firm keeps its own; the record with the counts only;
-- every table declared names a firm column that exists.
select plan(14);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, p.key, 'founding', '{}'
from (values (tests.id('firm_a')), (tests.id('firm_b'))) f(id), (select key from billing.plans limit 1) p;

insert into ops.import_batches (org_id, kind) values
  (tests.id('firm_a'), 'portfolio'), (tests.id('firm_a'), 'portfolio'), (tests.id('firm_b'), 'portfolio');

-- ---------- Only a test firm ----------

select tests.sign_in(tests.id('person_a'));
select is((select is_test from api.test_data_view()), false, 'a firm the operator never marked is no test firm');
select is((select counts from api.test_data_view()), '{}'::jsonb, 'and reads no count');
select throws_ok($$ select api.clear_test_data('apagar') $$, '42501', 'not_test_firm', 'nor erases anything');
select tests.sign_out();

update core.firm_entitlements set test_since = now() where org_id = tests.id('firm_a');

select tests.sign_in(tests.id('lawyer_a'));
select is((select decides from api.test_data_view()), false, 'a lawyer reads that they do not decide');
select throws_ok($$ select api.clear_test_data('apagar') $$, '42501', 'not_allowed', 'and erases nothing');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select is_test, decides, counts from api.test_data_view() $$,
  $$ values (true, true, '{"casos": 2}'::jsonb) $$, 'the partner of the test firm reads the counts');
select throws_ok($$ select api.clear_test_data('apaga') $$, '22023', 'word_invalid', 'another word erases nothing');
select is(api.clear_test_data(' Apagar '), '{"casos": 2}'::jsonb, 'the word typed erases, and says how many');
select tests.sign_out();

select is((select count(*)::int from ops.import_batches where org_id = tests.id('firm_a')), 0, 'the firm''s work is gone');
select is((select count(*)::int from ops.import_batches where org_id = tests.id('firm_b')), 1, 'the other firm keeps its own');
select is((select count(*)::int from core.memberships where org_id = tests.id('firm_a')), 2, 'the team stays');
select is(
  (select metadata from ops.audit_events where action = 'core.test_data_cleared' and org_id = tests.id('firm_a')),
  '{"counts": {"casos": 2}}'::jsonb, 'on the record with the counts only');

-- ---------- In a visit ----------

select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.clear_test_data('apagar') $$, '42501', 'in_visit', 'never in a support visit');
select set_config('app.visit', '', true);
select tests.sign_out();

select is(
  (select count(*)::int from ops.mark_sources s
   where s.test_data and not exists (
     select 1 from information_schema.columns c
     where c.table_schema || '.' || c.table_name = s.table_name and c.column_name = s.firm_column)),
  0, 'every table declared as test data has its firm column');

select * from finish();
