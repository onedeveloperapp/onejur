-- The names of the frame (docs/PLANO.md 4.6), with two firms: each person reads their own firm's name and their own,
-- never the other firm's; a person whose second factor is due reads no firm, and one with no firm reads only their name.
-- The plan of the indicator (parity ID-057) is the firm's own, read by name, with where it comes from.
select plan(15);

select tests.two_firms();
select tests.keep('guarded_a', tests.person('protegida.a', true));
select tests.member(tests.id('firm_a'), tests.id('guarded_a'), 'controladoria');
select tests.keep('loose', tests.person('sem.escritorio'));

-- Firm A on the floor its founding gives, firm B on a plan of its own, so a plan read from the other firm would show.
insert into billing.plans (key, name, limits, monthly_cents, on_sale)
values ('moldura_b', 'Plano da Moldura B', '{"assentos_max": 10}'::jsonb, 10000, false);
insert into core.firm_entitlements (org_id, plan_key, source, limits)
values (tests.id('firm_a'), 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb),
       (tests.id('firm_b'), 'moldura_b', 'courtesy', '{"assentos_max": 10}'::jsonb);

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select firm_name, person_name from api.my_frame() $$,
  $$ values ('Escritório de Teste A', 'Pessoa A') $$,
  'A: reads firm A and their own name'
);
select results_eq(
  $$ select plan_name, plan_source from api.my_frame() $$,
  $$ values ('Cortesia', 'founding') $$,
  'A: reads the plan of firm A by name, with where it comes from'
);

select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select firm_name, person_name from api.my_frame() $$,
  $$ values ('Escritório de Teste B', 'Pessoa B') $$,
  'B: reads firm B and their own name, never A'
);
select results_eq(
  $$ select plan_name, plan_source from api.my_frame() $$,
  $$ values ('Plano da Moldura B', 'courtesy') $$,
  'B: reads the plan of firm B, never A''s'
);

select tests.sign_out();
select tests.sign_in(tests.id('guarded_a'), 'aal1');
select is((select firm_name from api.my_frame()), null, 'second factor due: reads no firm');
select is((select plan_name from api.my_frame()), null, 'second factor due: reads no plan');
select tests.sign_out();
select tests.sign_in(tests.id('guarded_a'), 'aal2');
select is((select firm_name from api.my_frame()), 'Escritório de Teste A', 'second factor used: reads firm A');

select tests.sign_out();
select tests.sign_in(tests.id('loose'));
select is((select firm_name from api.my_frame()), null, 'no firm yet: reads no firm');
select is((select person_name from api.my_frame()), 'Sem Escritorio', 'no firm yet: reads their own name');
select is((select plan_name from api.my_frame()), null, 'no firm yet: reads no plan');

select is((select plans_on_sale from api.my_frame()), null, 'no firm yet: reads nothing of the plans on sale');

-- "Ver os planos" shows only while OneJur sells a plan: none on sale, then one.
select tests.sign_out();
update billing.plans set on_sale = false;
select tests.sign_in(tests.id('person_a'));
select is((select plans_on_sale from api.my_frame()), false, 'no plan on sale: the frame says so');
select tests.sign_out();
update billing.plans set on_sale = true where key = 'moldura_b';
select tests.sign_in(tests.id('person_b'));
select is((select plans_on_sale from api.my_frame()), true, 'a plan on sale: the frame says so');

select tests.sign_out();
select is(
  (select count(*)::int from information_schema.role_routine_grants
    where routine_schema = 'private' and routine_name = 'plans_on_sale' and grantee = 'anon'),
  0,
  'whether a plan is on sale is not given to a visitor through the helper'
);
select is(
  (select count(*)::int from information_schema.role_routine_grants
    where routine_schema = 'private' and routine_name = 'plan_name' and grantee = 'anon'),
  0,
  'the name of a plan by key is not given to a visitor'
);

select * from finish();
