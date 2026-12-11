-- OneJur's own subscription (parity ID-048 to ID-053), with two firms: who manages a firm saves who pays and starts a
-- checkout, kept before the provider and answered again on a second press; the provider's ids kept once; the webhook
-- kept once by its event; the worker applies each event in any order (paid, failed, returned, ended), moves what the
-- firm may (the subscription, else the courtesy, else the floor) and settles it again at each end; a change of plan, a
-- cancellation at the end of the paid time and its undoing; an abandoned checkout; and each firm sees only its own.
select plan(78);

-- The inbox row of an event, read in any role.
create function tests.inbox(p_event text) returns bigint
language sql stable security definer set search_path = '' as $$
  select id from billing.webhook_inbox where event_id = p_event
$$;
grant execute on function tests.inbox(text) to public;

select tests.two_firms();
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'));
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
insert into billing.plans (key, name, monthly_cents, yearly_cents, on_sale, limits, position) values
  ('escritorio', 'Escritório', 49900, null, true, '{"assentos_max": 5}', 1),
  ('banca', 'Banca', 79900, 799000, true, '{"assentos_max": 20}', 2),
  ('antigo', 'Antigo', 29900, null, false, '{}', 3);

-- ---------- Who pays ----------

select tests.sign_in(tests.id('member_a'));
select throws_ok($$ select api.save_billing_profile('Escritório de Teste A', '52998224725', 'pagar@a.test') $$,
  '42501', 'not_allowed', 'a member who does not manage the firm saves no billing profile');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.save_billing_profile('Escritório de Teste A', '52998224725', 'pagar@a.test') $$,
  '42501', 'no_firm', 'nor the titular at aal1, who has a factor');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.save_billing_profile('Escritório de Teste A', '123', 'pagar@a.test') $$,
  '22023', 'document_invalid', 'a document neither CPF nor CNPJ is refused');
select throws_ok($$ select api.save_billing_profile('Escritório de Teste A', '52998224725', 'pagar') $$,
  '22023', 'email_invalid', 'an e-mail with no domain is refused');
select is(api.save_billing_profile('Escritório de Teste A', '529.982.247-25', 'Pagar@A.test', '74000-000', '12',
  '(62) 99999-0000'), 'saved', 'the titular saves who pays, the masks taken off');
select is(api.save_billing_profile('Escritório de Teste A', '52998224725', 'pagar@a.test', '74000000', '12',
  '62999990000'), 'unchanged', 'the same profile again changes nothing');

-- ---------- The checkout ----------

select throws_ok($$ select api.checkout_begin('antigo', 'monthly', 'pix', 'fake') $$, '22023', 'plan_not_for_sale',
  'a plan not on sale is not bought');
select throws_ok($$ select api.checkout_begin('escritorio', 'yearly', 'pix', 'fake') $$, '22023', 'cycle_not_offered',
  'nor a cycle the plan has no price for');
select tests.keep('sub_a', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') ->> 'subscription_id')::uuid);
select is((api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') ->> 'subscription_id')::uuid, tests.id('sub_a'),
  'a second press answers the same checkout');
select is(api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') -> 'payer' ->> 'document', '52998224725',
  'and gives the app who pays, for the provider');
select tests.sign_out();
select is((select status from billing.subscriptions where id = tests.id('sub_a')), 'checkout',
  'the checkout is kept before the provider is called');
select ok((select run_at > now() + interval '23 hours' from ops.jobs
           where kind = 'billing.expire_checkout' and key = tests.id('sub_a')::text),
  'its end is enqueued for checkout_hours ahead');
select tests.sign_in(tests.id('person_a'));
select is(api.checkout_started(tests.id('sub_a'), 'cus_fake000001', 'sub_fake000002',
  '{"id": "pay_fake000003", "status": "pending", "method": "pix", "valueCents": 49900, "dueDate": "2099-03-10",
    "invoiceUrl": "https://cobranca.invalid/i/pay_fake000003"}'::jsonb), 'recorded',
  'the provider''s answer is kept');
select throws_ok($$ select api.checkout_started(tests.id('sub_a'), 'cus_fake000001', 'sub_outra') $$, '22023',
  'conflict', 'another provider id for the same subscription is a conflict');
select throws_ok($$ select api.checkout_begin('banca', 'monthly', 'pix', 'fake') $$, '22023', 'checkout_open',
  'a checkout already at the provider must be given up before another plan');
select tests.sign_out();
select is((select provider_customer_id from billing.billing_profiles where org_id = tests.id('firm_a')),
  'cus_fake000001', 'the provider''s customer is kept on the billing profile');
select is((select status from billing.invoices where provider_charge_id = 'pay_fake000003'), 'pending',
  'the first charge is mirrored, pending');

select tests.sign_in(tests.id('member_a'));
select is(api.billing_view() - 'plan', '{"can_manage": false}'::jsonb,
  'a member reads the plan the firm has and nothing of the payments');
select is(api.billing_view() -> 'plan' ->> 'key', 'cortesia', 'the plan is still the founding courtesy');
select tests.sign_out();

-- ---------- The webhook and the event paid ----------

select set_config('role', 'app_server', true);
select is(api.billing_webhook_receive('fake', 'evt_1', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_fake000003", "subscriptionId": "sub_fake000002", "valueCents": 49900, "paidOn": "2099-03-09",
    "cycleStart": "2099-03-10", "invoiceUrl": "https://cobranca.invalid/i/pay_fake000003",
    "reference": null}'::jsonb), 'kept', 'the server keeps an event once');
select is(api.billing_webhook_receive('fake', 'evt_1', 'PAYMENT_RECEIVED', 'paid', '{}'::jsonb), 'duplicate',
  'the same event again is a duplicate');
select is(api.billing_webhook_receive('fake', 'evt_x', 'PAYMENT_CREATED', 'ignored', '{}'::jsonb), 'kept',
  'an event OneJur does not act on is kept too');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'billing.event'), 1,
  'one job for the event to act on, none for the ignored one');

select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_1')), 'paid', 'the worker applies the payment');
select is(worker.billing_event(tests.inbox('evt_1')), 'nothing', 'and a second time does nothing');
select tests.sign_out();
select is((select status || ' ' || paid_through from billing.subscriptions where id = tests.id('sub_a')),
  'active 2099-04-10', 'the subscription is active, paid to the next cycle''s day');
select is((select status || ' ' || paid_on from billing.invoices where provider_charge_id = 'pay_fake000003'),
  'paid 2099-03-09', 'the charge is paid');
select is((select plan_key || ' ' || source || ' ' || (limits ->> 'assentos_max') from core.firm_entitlements
           where org_id = tests.id('firm_a')), 'escritorio subscription 5', 'what the firm may is the plan bought');
select is((select valid_until from core.firm_entitlements where org_id = tests.id('firm_a')),
  '2099-04-10 00:00:00-03'::timestamptz, 'until its paid time ends, in Brasília');
select ok(exists (select 1 from ops.audit_events where action = 'billing.subscription_active'
                  and entity_id = tests.id('sub_a')::text and actor_type = 'system'), 'on the record as the system');
select ok((select run_at = '2099-04-10 00:00:00-03' from ops.jobs where kind = 'billing.settle'
           and key = tests.id('firm_a')::text), 'the next end is enqueued');

-- ---------- An event of a subscription not recorded yet ----------

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_2', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_y", "subscriptionId": "sub_ainda_nao", "valueCents": 100, "paidOn": "2099-03-09"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_2')), 'retry', 'a recent event of an unknown subscription waits');
select tests.sign_out();
update billing.webhook_inbox set received_at = now() - interval '31 minutes' where event_id = 'evt_2';
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_2')), 'unknown_subscription', 'after half an hour it is kept as unknown');
select tests.sign_out();
select ok((select count > 0 from ops.alerts where kind = 'billing' and key = 'unknown_subscription'),
  'and counted for the operator');

-- ---------- A change of plan ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.change_plan('antigo') $$, '22023', 'plan_not_for_sale', 'not to a plan off sale');
select is(api.change_plan('banca'), 'changed', 'the titular moves to another plan of the same cycle');
select is(api.change_plan('banca'), 'unchanged', 'the same change twice answers the same');
select tests.sign_out();
select is((select plan_key || ' ' || value_cents from billing.subscriptions where id = tests.id('sub_a')),
  'banca 79900', 'the subscription takes the plan and its price');
select is((select limits ->> 'assentos_max' from core.firm_entitlements where org_id = tests.id('firm_a')), '20',
  'what the firm may changes now');

-- ---------- A failed charge, then paid ----------

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_3', 'PAYMENT_OVERDUE', 'failed',
  '{"chargeId": "pay_fake000009", "subscriptionId": "sub_fake000002", "valueCents": 79900}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_3')), 'failed',
  'a charge that failed is applied');
select tests.sign_out();
select is((select status from billing.subscriptions where id = tests.id('sub_a')), 'past_due', 'the subscription is past due');
select is((select grace_until from core.firm_entitlements where org_id = tests.id('firm_a')),
  '2099-04-17 00:00:00-03'::timestamptz, 'the plan stays through the grace');
select ok(exists (select 1 from private.attention_payment_failed() d where d.subject_id = tests.id('sub_a')::text),
  'and who manages the firm is asked to pay');
select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_4', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_fake000009", "subscriptionId": "sub_fake000002", "valueCents": 79900, "paidOn": "2099-04-12",
    "cycleStart": "2099-04-10"}'::jsonb);
select api.billing_webhook_receive('fake', 'evt_5', 'PAYMENT_OVERDUE', 'failed',
  '{"chargeId": "pay_fake000009", "subscriptionId": "sub_fake000002", "valueCents": 79900}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_4')), 'paid',
  'the late payment is applied');
select is(worker.billing_event(tests.inbox('evt_5')), 'stale',
  'and a failure that arrives after it changes nothing');
select tests.sign_out();
select is((select status || ' ' || paid_through || ' ' || coalesce(grace_until::text, '-')
           from billing.subscriptions where id = tests.id('sub_a')), 'active 2099-05-10 -',
  'the subscription is active again, paid to the next cycle');

-- ---------- Cancel at the end of the paid time, and undo ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.cancel_subscription('porque sim') $$, '22023', 'reason_invalid', 'a reason off the list is refused');
select is(api.cancel_subscription('price', 'Caro para a fase do escritório'), 'scheduled',
  'the titular cancels for the end of the paid time');
select is(api.cancel_subscription('price'), 'unchanged', 'twice changes nothing');
select throws_ok($$ select api.change_plan('escritorio') $$, '22023', 'cancel_scheduled', 'nor is the plan changed then');
select tests.sign_out();
select is((select cancel_at from billing.subscriptions where id = tests.id('sub_a')), '2099-05-10'::date,
  'it ends on the day its paid time ends');
select is((select valid_until::text || ' ' || coalesce(grace_until::text, '-') from core.firm_entitlements
           where org_id = tests.id('firm_a')), (('2099-05-10 00:00:00-03'::timestamptz)::text || ' -'),
  'the plan stays to that day, with no grace');
select tests.sign_in(tests.id('person_a'));
select is(api.undo_cancel(), 'undone', 'and the cancellation is undone while the period runs');
select is(api.cancel_subscription('not_using'), 'scheduled', 'then made again');
select tests.sign_out();

-- The day came: the worker lists it to end at the provider, then closes it and the firm falls to the floor.
update billing.subscriptions set cancel_at = current_date - 1, paid_through = current_date - 1
where id = tests.id('sub_a');
select tests.as_worker();
select is((select string_agg(provider_subscription_id, ',') from worker.billing_settle_ends(tests.id('firm_a'))),
  'sub_fake000002', 'the worker learns which subscription to end at the provider');
select is(worker.billing_settle(tests.id('firm_a')), 'founding', 'and settles the firm');
select tests.sign_out();
select is((select status from billing.subscriptions where id = tests.id('sub_a')), 'canceled', 'the subscription ended');
select is((select plan_key || ' ' || source from core.firm_entitlements where org_id = tests.id('firm_a')),
  'cortesia founding', 'what the firm may is the floor again');

-- ---------- Firm B: a payment returned, an abandoned checkout, the courtesy ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') $$, '22023', 'profile_missing',
  'no checkout before who pays is saved');
select api.save_billing_profile('Escritório de Teste B', '11144477735', 'pagar@b.test');
select tests.keep('sub_b', (api.checkout_begin('escritorio', 'monthly', 'credit_card', 'fake') ->> 'subscription_id')::uuid);
select throws_ok($$ select api.checkout_started(tests.id('sub_a'), 'cus_b', 'sub_b') $$, 'P0002', 'not_found',
  'a firm keeps no provider answer on another firm''s subscription');
select api.checkout_started(tests.id('sub_b'), 'cus_b', 'sub_fake_b');
select is(api.billing_view() -> 'subscription' ->> 'id', tests.id('sub_b')::text,
  'the firm reads its own subscription, never the other''s');
select tests.sign_out();

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_b1', 'PAYMENT_CONFIRMED', 'paid',
  format('{"chargeId": "pay_b1", "subscriptionId": "sub_fake_b", "valueCents": 49900, "paidOn": "%s", "cycleStart": "%s"}',
    current_date, current_date)::jsonb);
select api.billing_webhook_receive('fake', 'evt_b2', 'PAYMENT_CHARGEBACK_REQUESTED', 'reverted',
  '{"chargeId": "pay_b1", "subscriptionId": "sub_fake_b", "how": "chargeback"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select worker.billing_event(tests.inbox('evt_b1'));
select tests.sign_out();
select is((select source from core.firm_entitlements where org_id = tests.id('firm_b')), 'subscription',
  'firm B paid by card and has its plan');
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_b2')), 'reverted',
  'a chargeback is applied');
select tests.sign_out();
select is((select status from billing.invoices where provider_charge_id = 'pay_b1'), 'chargeback',
  'the charge is marked contested');
select is((select status || ' ' || (grace_until <= now()) from billing.subscriptions where id = tests.id('sub_b')),
  'past_due true', 'its paid time went back, with no grace');
select is((select source from core.firm_entitlements where org_id = tests.id('firm_b')), 'founding',
  'and the firm is at the floor again');

-- The provider ends it (ended in its panel): the subscription is canceled; then a checkout nobody pays expires.
select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_b3', 'SUBSCRIPTION_DELETED', 'canceled',
  '{"subscriptionId": "sub_fake_b", "reference": null}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_b3')), 'canceled',
  'the provider''s end is applied');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('sub_b2', (api.checkout_begin('banca', 'monthly', 'pix', 'fake') ->> 'subscription_id')::uuid);
select tests.sign_out();
update billing.subscriptions set checkout_expires_at = now() - interval '1 minute' where id = tests.id('sub_b2');
select tests.as_worker();
select is(worker.billing_checkout_due(tests.id('sub_b2')) ->> 'due', 'true', 'the checkout reached its end');
select is(worker.billing_checkout_expire(tests.id('sub_b2')), 'abandoned', 'and is abandoned');
select tests.sign_out();
select ok(exists (select 1 from ops.audit_events where action = 'billing.checkout_abandoned'
                  and entity_id = tests.id('sub_b2')::text), 'on the record');
insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method)
values (tests.id('firm_b'), tests.id('sub_b2'), 'pay_b2', 19900, current_date, 'pending', 'pix');
select tests.keep('inv_b2', (select id from billing.invoices where provider_charge_id = 'pay_b2'));
select tests.keep('inv_b1', (select id from billing.invoices where provider_charge_id = 'pay_b1'));
select tests.sign_in(tests.id('person_b'));
select is((select i ->> 'status' from jsonb_array_elements(api.billing_view() -> 'invoices') i
           where i ->> 'id' = tests.id('inv_b2')::text), 'canceled',
  'the charge of a checkout given up is said cancelled, never owed');
select is((select i ->> 'status' from jsonb_array_elements(api.billing_view() -> 'invoices') i
           where i ->> 'id' = tests.id('inv_b1')::text), 'chargeback',
  'a charge that was settled keeps its state after the subscription ended');
select tests.sign_out();
select is((select status from billing.invoices where id = tests.id('inv_b2')), 'pending',
  'the mirror keeps what the provider said, so a payment that still arrives is applied');

-- The operator's courtesy holds the firm while no subscription does.
insert into billing.courtesies (org_id, plan_key, until, note, given_by)
values (tests.id('firm_b'), 'banca', now() + interval '30 days', 'Escritório piloto do lançamento', tests.id('person_b'));
select is(private.billing_settle(tests.id('firm_b')), 'courtesy', 'a courtesy running governs');
select is((select plan_key from core.firm_entitlements where org_id = tests.id('firm_b')), 'banca',
  'with the plan it gives');

-- ---------- Who runs what ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.billing_webhook_receive('fake', 'evt_z', 'PAYMENT_RECEIVED', 'paid', '{}'::jsonb) $$,
  '42501', null, 'a person keeps no provider event');
select throws_ok($$ select worker.billing_event(1) $$, '42501', null, 'nor applies one');
select tests.sign_out();
delete from ops.jobs where kind = 'billing.event';
update billing.webhook_inbox set done_at = null, outcome = null where event_id = 'evt_x';
select sign(worker.reconcile_billing_event())::int;
select is((select count(*)::int from ops.jobs where kind = 'billing.event'), 1,
  'the hourly net enqueues again an event kept and never applied');

select * from finish();
