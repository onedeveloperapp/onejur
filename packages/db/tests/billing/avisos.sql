-- The e-mails of the firm's subscription (parity ID-050), with two firms: when a checkout is paid, each person who
-- manages the firm account (the owner and the admins) gets one e-mail reserved, never a member, and a renewal reserves
-- none; when a subscription ends, by the provider while late (payment), by the provider otherwise (ended), by the firm
-- at once (requested) or at the end it scheduled (requested), each of them gets one, with the cause; the worker reads
-- what it writes from, and nothing for a person who no longer manages the firm.
select plan(23);

create or replace function tests.inbox(p_event text) returns bigint
language sql stable security definer set search_path = '' as $$
  select id from billing.webhook_inbox where event_id = p_event
$$;
grant execute on function tests.inbox(text) to public;

-- The e-mails reserved for a subscription, by kind: "recipient:cause" in order of the recipient.
create or replace function tests.mails(p_subscription uuid, p_kind text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(string_agg(recipient || ':' || coalesce(params ->> 'cause', ''), ',' order by recipient), '')
  from ops.outbound_notices where subject_type = 'subscription' and subject_id = p_subscription::text and kind = p_kind
$$;
grant execute on function tests.mails(uuid, text) to public;

select tests.two_firms();
select tests.keep('admin_a', tests.person('gestora.a'));
select tests.member(tests.id('firm_a'), tests.id('admin_a'), 'advogado', 'admin');
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'));
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
insert into billing.plans (key, name, monthly_cents, yearly_cents, on_sale, limits, position) values
  ('escritorio', 'Escritório', 49900, null, true, '{"assentos_max": 5}', 1);

-- The managers of firm A, in the order the e-mails are listed.
select tests.keep('first_a', (select x from unnest(array[tests.id('person_a'), tests.id('admin_a')]) x
                               order by x::text limit 1));
select tests.keep('second_a', (select x from unnest(array[tests.id('person_a'), tests.id('admin_a')]) x
                                order by x::text desc limit 1));

-- ---------- Paid: the plan is active ----------

select tests.sign_in(tests.id('person_a'));
select api.save_billing_profile('Escritório de Teste A', '52998224725', 'pagar@a.test');
select tests.keep('sub_a', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') ->> 'subscription_id')::uuid);
select api.checkout_started(tests.id('sub_a'), 'cus_aviso_a', 'sub_aviso_a',
  '{"id": "pay_aviso_a1", "status": "pending", "method": "pix", "valueCents": 49900, "dueDate": "2099-03-10"}'::jsonb);
select tests.sign_out();
select is(tests.mails(tests.id('sub_a'), 'billing.subscription_active'), '',
  'a checkout not paid yet reserves no e-mail');

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_aviso_1', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_aviso_a1", "subscriptionId": "sub_aviso_a", "valueCents": 49900, "paidOn": "2099-03-09",
    "cycleStart": "2099-03-10"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_aviso_1')), 'paid', 'the payment is applied');
select tests.sign_out();
select is(tests.mails(tests.id('sub_a'), 'billing.subscription_active'),
  tests.id('first_a')::text || ':,' || tests.id('second_a')::text || ':',
  'the owner and the admin each get the e-mail of the plan active, the member none');
select is((select count(*)::int from ops.jobs j join ops.outbound_notices n on n.id::text = j.key
           where j.kind = 'ops.email_send' and n.subject_id = tests.id('sub_a')::text), 2,
  'each is enqueued to be sent');

select tests.as_worker();
select is((select email || ' · ' || firm_name || ' · ' || plan_name || ' · ' || cycle || ' · ' || next_day || ' · '
                  || next_cents || ' · ' || now_plan || ' · ' || now_source
           from worker.billing_mail_facts(tests.id('sub_a'), tests.id('person_a'))),
  'pessoa.a@exemplo.test · Escritório de Teste A · Escritório · monthly · 2099-04-10 · 49900 · Escritório · subscription',
  'the worker reads the address, the firm, the plan, the next charge and the plan the firm has');
select is((select count(*)::int from worker.billing_mail_facts(tests.id('sub_a'), tests.id('member_a'))), 0,
  'and nothing for a member who does not manage the firm');
select tests.sign_out();

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_aviso_2', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_aviso_a2", "subscriptionId": "sub_aviso_a", "valueCents": 49900, "paidOn": "2099-04-09",
    "cycleStart": "2099-04-10"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_aviso_2')), 'paid', 'a renewal is applied');
select tests.sign_out();
select is((select count(*)::int from ops.outbound_notices where subject_id = tests.id('sub_a')::text), 2,
  'and reserves no e-mail');

-- ---------- Ended by the provider while late: the payment ----------

-- Late, the paid time is behind (the dates of the fixture are in 2099).
update billing.subscriptions set paid_through = current_date - 10 where id = tests.id('sub_a');

select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_aviso_3', 'PAYMENT_OVERDUE', 'failed',
  '{"chargeId": "pay_aviso_a3", "subscriptionId": "sub_aviso_a", "valueCents": 49900}'::jsonb);
select api.billing_webhook_receive('fake', 'evt_aviso_4', 'SUBSCRIPTION_DELETED', 'canceled',
  '{"subscriptionId": "sub_aviso_a", "reference": null}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select is(worker.billing_event(tests.inbox('evt_aviso_3')), 'failed', 'a charge fails');
select is(worker.billing_event(tests.inbox('evt_aviso_4')), 'canceled', 'then the provider ends the subscription');
select tests.sign_out();
select is(tests.mails(tests.id('sub_a'), 'billing.subscription_ended'),
  tests.id('first_a')::text || ':payment,' || tests.id('second_a')::text || ':payment',
  'each manager gets the e-mail of the end, its cause the payment');
select tests.as_worker();
select is((select status || ' · ' || now_plan || ' · ' || now_source || ' · ' || (ended_at is not null)
           from worker.billing_mail_facts(tests.id('sub_a'), tests.id('admin_a'))),
  'canceled · Cortesia · founding · true', 'the worker reads that the firm went back to the floor');
select tests.sign_out();

update core.memberships set role = 'member' where org_id = tests.id('firm_a') and user_id = tests.id('admin_a');
select tests.as_worker();
select is((select count(*)::int from worker.billing_mail_facts(tests.id('sub_a'), tests.id('admin_a'))), 0,
  'an admin who no longer manages the firm is written nothing');
select tests.sign_out();

-- ---------- Firm B: ended by the firm, at once and at the end it scheduled ----------

select tests.sign_in(tests.id('person_b'));
select api.save_billing_profile('Escritório de Teste B', '11144477735', 'pagar@b.test');
select tests.keep('sub_b', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') ->> 'subscription_id')::uuid);
select api.checkout_started(tests.id('sub_b'), 'cus_aviso_b', 'sub_aviso_b',
  '{"id": "pay_aviso_b1", "status": "pending", "method": "pix", "valueCents": 49900, "dueDate": "2099-03-10"}'::jsonb);
select tests.sign_out();
select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_aviso_b1', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_aviso_b1", "subscriptionId": "sub_aviso_b", "valueCents": 49900, "paidOn": "2099-03-09",
    "cycleStart": "2099-03-10"}'::jsonb);
select api.billing_webhook_receive('fake', 'evt_aviso_b2', 'PAYMENT_OVERDUE', 'failed',
  '{"chargeId": "pay_aviso_b2", "subscriptionId": "sub_aviso_b", "valueCents": 49900}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select worker.billing_event(tests.inbox('evt_aviso_b1'));
select worker.billing_event(tests.inbox('evt_aviso_b2'));
select tests.sign_out();
select is(tests.mails(tests.id('sub_b'), 'billing.subscription_active'), tests.id('person_b')::text || ':',
  'firm B''s titular gets the e-mail of its plan active');
select is(tests.mails(tests.id('sub_a'), 'billing.subscription_active'),
  tests.id('first_a')::text || ':,' || tests.id('second_a')::text || ':', 'and firm A''s e-mails are as they were');

update billing.subscriptions set paid_through = current_date - 10 where id = tests.id('sub_b');
select tests.sign_in(tests.id('person_b'));
select is(api.cancel_subscription('price'), 'ended', 'the titular ends the late subscription at once');
select tests.sign_out();
select is(tests.mails(tests.id('sub_b'), 'billing.subscription_ended'), tests.id('person_b')::text || ':requested',
  'and gets the e-mail of the end, its cause the request');

select tests.sign_in(tests.id('person_b'));
select tests.keep('sub_b2', (api.checkout_begin('escritorio', 'monthly', 'pix', 'fake') ->> 'subscription_id')::uuid);
select api.checkout_started(tests.id('sub_b2'), 'cus_aviso_b', 'sub_aviso_b2',
  '{"id": "pay_aviso_b3", "status": "pending", "method": "pix", "valueCents": 49900, "dueDate": "2099-03-10"}'::jsonb);
select tests.sign_out();
select set_config('role', 'app_server', true);
select api.billing_webhook_receive('fake', 'evt_aviso_b3', 'PAYMENT_RECEIVED', 'paid',
  '{"chargeId": "pay_aviso_b3", "subscriptionId": "sub_aviso_b2", "valueCents": 49900, "paidOn": "2099-03-09",
    "cycleStart": "2099-03-10"}'::jsonb);
select tests.sign_out();
select tests.as_worker();
select worker.billing_event(tests.inbox('evt_aviso_b3'));
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.cancel_subscription('not_using'), 'scheduled', 'a new subscription is cancelled for its end');
select tests.sign_out();
select is(tests.mails(tests.id('sub_b2'), 'billing.subscription_ended'), '',
  'which reserves no e-mail while the paid time runs');
update billing.subscriptions set cancel_at = current_date - 1, paid_through = current_date - 1
where id = tests.id('sub_b2');
select tests.as_worker();
select is(worker.billing_settle(tests.id('firm_b')), 'founding', 'the end it scheduled comes');
select is(worker.billing_settle(tests.id('firm_b')), 'founding', 'and comes once');
select tests.sign_out();
select is(tests.mails(tests.id('sub_b2'), 'billing.subscription_ended'), tests.id('person_b')::text || ':requested',
  'the titular gets one e-mail of the end, its cause the request');

select throws_ok($$ select private.billing_mail('billing.outra', tests.id('sub_b2')) $$, '22023', 'invalid',
  'a kind of e-mail the subscription does not have is refused');

select * from finish();
