-- The operator's billing console (parity ID-047, ID-056), with two firms: only an operator at aal2 reads and writes the
-- plans; a plan on sale has a monthly price and whole limits; a new limit reaches the firms on the plan at once; a
-- courtesy is given and ended with a note, moves what the firm may and is enqueued to end, and is refused while the
-- firm pays at the provider; the dossier says what each firm pays, never the provider's ids; a firm reads only its own.
select plan(38);

select tests.two_firms();
select tests.operator();
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;

-- ---------- Who may ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.save_plan('escritorio', 'Escritório', 49900, null, true, '{}', 1) $$, '42501', null,
  'a titular writes no plan');
select throws_ok($$ select admin.give_courtesy(tests.id('firm_a'), 'cortesia', null, 'Cortesia de teste') $$, '42501',
  null, 'nor gives a courtesy');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.billing_plans() $$, '42501', 'not_operator', 'an operator at aal1 reads no plan');
select tests.sign_out();

-- ---------- The plans ----------

select tests.as_operator();
select throws_ok($$ select admin.save_plan('Escritorio', 'Escritório', 49900, null, true, '{}', 1) $$, '22023',
  'invalid', 'a key with a capital letter is refused');
select throws_ok($$ select admin.save_plan('escritorio', 'E', 49900, null, true, '{}', 1) $$, '22023', 'name_invalid',
  'a name of one letter is refused');
select throws_ok($$ select admin.save_plan('escritorio', 'Escritório', 0, null, true, '{}', 1) $$, '22023',
  'price_invalid', 'a price of zero is refused');
select throws_ok($$ select admin.save_plan('escritorio', 'Escritório', null, 499000, true, '{}', 1) $$, '22023',
  'price_missing', 'a plan on sale has a monthly price');
select throws_ok($$ select admin.save_plan('escritorio', 'Escritório', 49900, null, true, '{"assentos_max": 2.5}', 1) $$,
  '22023', 'limits_invalid', 'a limit is a whole number');
select throws_ok($$ select admin.save_plan('escritorio', 'Escritório', 49900, null, true, '{"assentos_max": -1}', 1) $$,
  '22023', 'limits_invalid', 'of at least 0');
select is(admin.save_plan('escritorio', 'Escritório', 49900, 499000, true, '{"assentos_max": 5}', 1), 'created',
  'the operator creates a plan on sale, by month and by year');
select is(admin.save_plan('escritorio', 'Escritório', 49900, 499000, true, '{"assentos_max": 5}', 1), 'unchanged',
  'the same plan again changes nothing');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'admin.plan_saved'), 1,
  'and the trail has it once');
select tests.as_operator();
select is(jsonb_array_length(admin.billing_plans()), 2, 'the console lists every plan, the floor included');
select is((select p ->> 'floor' from jsonb_array_elements(admin.billing_plans()) p where p ->> 'key' = 'cortesia'),
  'true', 'and says which is the floor');
select is((select p ->> 'firms' from jsonb_array_elements(admin.billing_plans()) p where p ->> 'key' = 'cortesia'),
  '2', 'with how many firms have it');
select is(admin.save_plan('cortesia', 'Cortesia', null, null, false, '{"assentos_max": 3}', 0), 'saved',
  'the floor gets a new limit');
select tests.sign_out();
select is((select limits ->> 'assentos_max' from core.firm_entitlements where org_id = tests.id('firm_a')), '3',
  'which reaches firm A at once');
select is((select limits ->> 'assentos_max' from core.firm_entitlements where org_id = tests.id('firm_b')), '3',
  'and firm B');

-- ---------- A courtesy ----------

select tests.as_operator();
select throws_ok($$ select admin.give_courtesy(tests.id('firm_a'), 'escritorio', null, 'curto') $$, '22023',
  'note_invalid', 'a courtesy needs a note of 8 characters');
select throws_ok($$ select admin.give_courtesy(tests.id('firm_a'), 'escritorio', now() - interval '1 day',
  'Cortesia de teste') $$, '22023', 'until_invalid', 'and an end still to come');
select throws_ok($$ select admin.give_courtesy(tests.id('firm_a'), 'nenhum', null, 'Cortesia de teste') $$, 'P0002',
  'plan_not_found', 'of a plan that exists');
select is(admin.give_courtesy(tests.id('firm_a'), 'escritorio', now() + interval '30 days', 'Cortesia do piloto'),
  'given', 'the operator gives firm A a courtesy for thirty days');
select is(admin.give_courtesy(tests.id('firm_a'), 'escritorio', now() + interval '30 days', 'Cortesia do piloto'),
  'unchanged', 'the same courtesy again changes nothing');
select tests.sign_out();
select is((select plan_key || ':' || source from core.firm_entitlements where org_id = tests.id('firm_a')),
  'escritorio:courtesy', 'which moves what firm A may');
select is((select limits ->> 'assentos_max' from core.firm_entitlements where org_id = tests.id('firm_a')), '5',
  'with the limits of its plan');
select is((select plan_key from core.firm_entitlements where org_id = tests.id('firm_b')), 'cortesia',
  'and nothing of firm B');
select ok(exists (select 1 from ops.jobs where kind = 'billing.settle' and key = tests.id('firm_a')::text),
  'its end is enqueued, to settle firm A again then');

-- ---------- The dossier and the firm ----------

select tests.as_operator();
select is(admin.firm_account(tests.id('firm_a')) -> 'billing' -> 'courtesy' ->> 'plan_key', 'escritorio',
  'the dossier shows the courtesy');
select is(admin.firm_account(tests.id('firm_a')) -> 'billing' -> 'subscription', 'null'::jsonb,
  'and that firm A has no subscription');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.billing_view() -> 'plan' ->> 'source', 'courtesy', 'firm A reads its courtesy');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.billing_view() -> 'plan' ->> 'key', 'cortesia', 'firm B reads its own plan, never A''s');
select api.save_billing_profile('Escritório de Teste B', '11144477735', 'pagar@b.test');
select api.checkout_begin('escritorio', 'monthly', 'pix', 'fake');
select tests.sign_out();

select tests.as_operator();
select throws_ok($$ select admin.give_courtesy(tests.id('firm_b'), 'escritorio', null, 'Cortesia de teste') $$,
  '22023', 'subscribed', 'a firm whose purchase waits for its payment gets no courtesy');
select is(admin.firm_account(tests.id('firm_b')) -> 'billing' -> 'subscription' ->> 'status', 'checkout',
  'the dossier shows that subscription');
select ok(not (admin.firm_account(tests.id('firm_b')) -> 'billing' -> 'subscription' ? 'provider_subscription_id'),
  'never with the provider''s ids');

-- ---------- The end of a courtesy ----------

select is(admin.end_courtesy(tests.id('firm_a'), 'Fim do piloto'), 'ended', 'the operator ends the courtesy');
select is(admin.end_courtesy(tests.id('firm_a'), 'Fim do piloto'), 'unchanged', 'ending it again changes nothing');
select tests.sign_out();
select is((select plan_key || ':' || source from core.firm_entitlements where org_id = tests.id('firm_a')),
  'cortesia:founding', 'firm A goes back to the floor');
select is((select count(*)::int from ops.audit_events
           where action in ('admin.courtesy_given', 'admin.courtesy_ended') and org_id = tests.id('firm_a')), 2,
  'both on the firm''s trail');

select * from finish();
