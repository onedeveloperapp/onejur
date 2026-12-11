-- The coupons of OneJur's own subscription (D6; parity ID-049, ID-050, ID-056), with two firms: only an operator
-- writes a coupon; who manages a firm tries it and takes it at the checkout, on the plans and cycles it covers, held so
-- its last use is taken once and freed when a checkout is given up; the provider charges the price with it, the plan's
-- price stays beside it, the discount ends once its charges are paid (the worker puts the plan's price back) or when
-- the plan changes; and a firm reads only its own subscription's coupon.
select plan(44);

create function tests.inbox(p_event text) returns bigint
language sql stable security definer set search_path = '' as $$
  select id from billing.webhook_inbox where event_id = p_event
$$;
grant execute on function tests.inbox(text) to public;

select tests.two_firms();
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'));
select tests.operator();
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
insert into billing.plans (key, name, monthly_cents, yearly_cents, on_sale, limits, position) values
  ('escritorio', 'Escritório', 49900, null, true, '{"assentos_max": 5}', 1),
  ('banca', 'Banca', 79900, 799000, true, '{"assentos_max": 20}', 2),
  ('barato', 'Barato', 520, null, true, '{"assentos_max": 1}', 3);

-- ---------- The operator writes them ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.save_coupon('LANCA10', 10, null, null, 3, null, null, true, 'Lançamento da plataforma') $$,
  '42501', null, 'a titular reaches no function of the operator');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.save_coupon('x', 10, null, null, null, null, null, true, 'Lançamento da plataforma') $$,
  '22023', 'code_invalid', 'a code of one letter is refused');
select throws_ok($$ select admin.save_coupon('LANCA10', 10, 500, null, null, null, null, true, 'Lançamento da plataforma') $$,
  '22023', 'discount_invalid', 'a percent and an amount together are refused');
select throws_ok($$ select admin.save_coupon('LANCA10', 100, null, null, null, null, null, true, 'Lançamento da plataforma') $$,
  '22023', 'discount_invalid', 'a hundred percent is the courtesy''s, not a coupon''s');
select throws_ok($$ select admin.save_coupon('LANCA10', 10, null, array['nenhum'], null, null, null, true, 'Lançamento da plataforma') $$,
  '22023', 'plans_invalid', 'a plan that does not exist is refused');
select throws_ok($$ select admin.save_coupon('LANCA10', 10, null, null, null, null, now() - interval '1 day', true, 'Lançamento da plataforma') $$,
  '22023', 'until_invalid', 'a new coupon that already ended is refused');
select throws_ok($$ select admin.save_coupon('LANCA10', 10, null, null, null, null, null, true, 'curta') $$,
  '22023', 'note_invalid', 'a note under 8 characters is refused');
select is(admin.save_coupon(' lanca10 ', 10, null, null, 2, 1, null, true, 'Lançamento da plataforma'), 'created',
  'a coupon is written, its code in capitals');
select is(admin.save_coupon('LANCA10', 10, null, null, 2, 1, null, true, 'Lançamento da plataforma'), 'unchanged',
  'the same coupon again changes nothing');
select is(admin.save_coupon('BANCA50', null, 5000, array['banca'], null, null, null, true, 'Parceria com a seccional'),
  'created', 'an amount off one plan, for every charge');
select is(admin.save_coupon('VELHO', 20, null, null, null, null, null, false, 'Campanha que acabou'), 'created',
  'a coupon switched off');
select is((select jsonb_array_length(admin.billing_coupons())), 3, 'the console lists every coupon');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'admin.coupon_saved'), 3,
  'each coupon written is on the trail');

-- ---------- Who manages a firm tries one ----------

select tests.sign_in(tests.id('member_a'));
select throws_ok($$ select api.coupon_check('LANCA10') $$, '42501', 'not_allowed',
  'a member who does not manage the firm tries no coupon');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.coupon_check('NADA') $$, '22023', 'coupon_not_found', 'a coupon that does not exist');
select throws_ok($$ select api.coupon_check('velho') $$, '22023', 'coupon_not_found', 'nor one switched off');
select is(api.coupon_check(' lanca10 ') -> 'plans' -> 0 ->> 'monthly_cents', '44910',
  'the price of each plan with the coupon, typed in any case');
select is((select count(*)::int from jsonb_array_elements(api.coupon_check('LANCA10') -> 'plans') p
           where p ->> 'key' = 'barato'), 0, 'a plan whose price would fall under the least charge is not covered');
select is(api.coupon_check('BANCA50') -> 'plans', '[{"key": "banca", "yearly_cents": 794000, "monthly_cents": 74900}]'::jsonb,
  'a coupon of one plan covers that plan in each cycle it sells');

-- ---------- It is taken at the checkout ----------

select api.save_billing_profile('Escritório de Teste A', '52998224725', 'pagar@a.test');
select throws_ok($$ select api.checkout_begin('barato', 'monthly', 'pix', 'fake', 'LANCA10') $$, '22023',
  'coupon_not_for_plan', 'a coupon is not taken on a plan it does not cover');
select tests.keep('sub_a', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake', 'lanca10') ->> 'subscription_id')::uuid);
select tests.sign_out();
select is((select value_cents || ' ' || list_cents || ' ' || coupon_code || ' ' || coupon_charges
           from billing.subscriptions where id = tests.id('sub_a')), '44910 49900 LANCA10 2',
  'the checkout charges the price with the coupon and keeps the plan''s beside it');
select tests.sign_in(tests.id('person_b'));
select api.save_billing_profile('Escritório de Teste B', '11144477735', 'pagar@b.test');
select throws_ok($$ select api.checkout_begin('escritorio', 'monthly', 'pix', 'fake', 'LANCA10') $$, '22023',
  'coupon_used_up', 'its one use is taken: another firm finds it used up');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((api.checkout_begin('escritorio', 'monthly', 'pix', 'fake', 'LANCA10') ->> 'subscription_id')::uuid,
  tests.id('sub_a'), 'the firm that holds it takes it again on a second press');
select is(api.checkout_abandon(tests.id('sub_a')), 'abandoned', 'the firm gives the checkout up');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('sub_b', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake', 'LANCA10') ->> 'subscription_id')::uuid);
select isnt(tests.id('sub_b'), null, 'and its use is free again for another firm');
select is(api.checkout_started(tests.id('sub_b'), 'cus_b', 'sub_fake_b', null), 'recorded', 'the provider took it');
select is(api.billing_view() -> 'subscription' -> 'coupon',
  '{"code": "LANCA10", "list_cents": 49900, "charges_left": 2}'::jsonb,
  'the firm reads its coupon, the plan''s price and the discounted charges to come');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.billing_view() ->> 'subscription', null, 'firm A reads nothing of firm B''s coupon');
select tests.sign_out();

-- ---------- The discount ends with its charges ----------

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_c1', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_c1", "subscriptionId": "sub_fake_b", "valueCents": 44910, "paidOn": "2099-03-10",
    "cycleStart": "2099-03-10"}'::jsonb);
select api.billing_webhook_receive('fake', 'evt_c2', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_c2", "subscriptionId": "sub_fake_b", "valueCents": 44910, "paidOn": "2099-04-10",
    "cycleStart": "2099-04-10"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_c1')), 'paid', 'the first discounted charge is paid');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'billing.coupon_end'), 0,
  'with a discounted charge still to come, the discount holds');
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_c2')), 'paid', 'the last discounted charge is paid');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'billing.coupon_end' and key = tests.id('sub_b')::text), 1,
  'and the end of the discount is enqueued');
select tests.as_worker();
select is(worker.billing_coupon_due(tests.id('sub_b')) ->> 'list_cents', '49900',
  'the worker reads the plan''s price to give the provider');
select is(worker.billing_coupon_end(tests.id('sub_b')), 'ended', 'the discount ends');
select is(worker.billing_coupon_end(tests.id('sub_b')), 'nothing', 'once');
select tests.sign_out();
select is((select value_cents from billing.subscriptions where id = tests.id('sub_b')), 49900,
  'the subscription charges the plan''s price again');
select tests.sign_in(tests.id('person_b'));
select is(api.billing_view() -> 'subscription' ->> 'coupon', null, 'and the firm no longer reads a coupon running');
select tests.sign_out();
select ok(exists (select 1 from ops.audit_events where action = 'billing.coupon_ended'
                  and entity_id = tests.id('sub_b')::text), 'on the record');

-- ---------- A change of plan drops it ----------

select tests.as_operator();
select admin.save_coupon('LANCA10', 10, null, null, null, null, null, true, 'Lançamento da plataforma');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select tests.keep('sub_a2', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake', 'LANCA10') ->> 'subscription_id')::uuid);
select api.checkout_started(tests.id('sub_a2'), 'cus_a', 'sub_fake_a2', null);
select tests.sign_out();
select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_c3', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_c3", "subscriptionId": "sub_fake_a2", "valueCents": 44910, "paidOn": "2099-03-10",
    "cycleStart": "2099-03-10"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select worker.billing_event(tests.inbox('evt_c3'));
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'billing.coupon_end' and key = tests.id('sub_a2')::text), 0,
  'a coupon for every charge never ends by itself');
select tests.sign_in(tests.id('person_a'));
select is(api.billing_view() -> 'subscription' -> 'coupon' ->> 'charges_left', null,
  'and the firm reads it with no end');
select is(api.change_plan('banca'), 'changed', 'the firm changes plan');
select tests.sign_out();
select is((select value_cents || ' ' || list_cents || ' ' || (coupon_ended_at is not null)
           from billing.subscriptions where id = tests.id('sub_a2')), '79900 79900 true',
  'the new plan''s price, the coupon dropped with the old plan');
select is((select (metadata ->> 'coupon_dropped')::boolean from ops.audit_events
           where action = 'billing.plan_changed' and entity_id = tests.id('sub_a2')::text), true,
  'the trail says the coupon was dropped');
select is(worker.reconcile_billing_coupon_end(), 0, 'and no discount is left for the net to end');

select * from finish();
