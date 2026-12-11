-- The suspension of a subscription and the parts of the dossier (parity OP-005, OP-008, OP-009, OP-032), with two firms:
-- only the operator suspends, with a note; suspended, the firm falls to the floor and reads that it is, and who
-- manages it is told; taken back, it holds its plan again; the list counts it; the money leaves the rehearsals out;
-- and nothing of one firm is another's.
select plan(34);

select tests.two_firms();
select tests.operator();
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
insert into billing.plans (key, name, monthly_cents, on_sale, limits) values ('banca', 'Banca', 49900, true, '{"assentos_max": 7}');
insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider, first_due, paid_through)
values (tests.id('firm_a'), 'banca', 'monthly', 'pix', 49900, 'active', 'asaas', current_date, current_date + 20);
select tests.keep('sub_a', (select id from billing.subscriptions where org_id = tests.id('firm_a')));
select is(private.billing_settle(tests.id('firm_a')), 'subscription', 'firm A pays for its plan');

-- Who may.
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.suspend_subscription(tests.id('firm_a'), true, 'Motivo do ensaio') $$, '42501', null,
  'a titular suspends nothing');
select throws_ok($$ select admin.firm_money(tests.id('firm_a')) $$, '42501', null, 'nor reads the dossier''s money');
select throws_ok($$ select admin.firm_access(tests.id('firm_a')) $$, '42501', null, 'nor its entries');
select throws_ok($$ select admin.firm_operation(tests.id('firm_a')) $$, '42501', null, 'nor its operation');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.suspend_subscription(tests.id('firm_a'), true, 'Motivo do ensaio') $$, '42501',
  'not_operator', 'nor an operator at aal1');
select throws_ok($$ select admin.firm_money(tests.id('firm_a')) $$, '42501', 'not_operator', 'who reads no money');
select throws_ok($$ select admin.firm_access(tests.id('firm_a')) $$, '42501', 'not_operator', 'nor entries');
select throws_ok($$ select admin.firm_operation(tests.id('firm_a')) $$, '42501', 'not_operator', 'nor the operation');
select tests.sign_out();

-- Suspended.
select tests.as_operator();
select throws_ok($$ select admin.suspend_subscription(tests.id('firm_a'), true, 'curto') $$, '22023', 'note_invalid',
  'a suspension needs a note');
select throws_ok($$ select admin.suspend_subscription(tests.id('firm_b'), true, 'Motivo do ensaio') $$, '22023',
  'no_subscription', 'and a subscription');
select throws_ok($$ select admin.suspend_subscription(gen_random_uuid(), true, 'Motivo do ensaio') $$, 'P0002',
  'firm_not_found', 'of a firm that exists');
select is(admin.suspend_subscription(tests.id('firm_a'), true, 'Pagamento contestado no banco'), 'suspended',
  'the operator suspends firm A''s');
select is(admin.suspend_subscription(tests.id('firm_a'), true, 'Pagamento contestado no banco'), 'unchanged', 'once');
select is((admin.firms('suspended', '', 1) ->> 'matching')::int, 1, 'the list''s tile lists it');
select is((admin.platform_numbers() ->> 'suspended')::int, 1, 'the overview counts it');
select is(admin.firm_account(tests.id('firm_a')) -> 'billing' -> 'subscription' ->> 'suspended_note',
  'Pagamento contestado no banco', 'the dossier says why');
select tests.sign_out();
select is((select plan_key || ':' || source from core.firm_entitlements where org_id = tests.id('firm_a')),
  'cortesia:founding', 'firm A falls to the floor');
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_a')
  and message_key = 'escritorio.notice_suspended'), 1, 'who manages it is told');
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_b')), 0, 'nobody of B is');
select tests.sign_in(tests.id('person_a'));
select is(api.billing_view() -> 'subscription' ->> 'suspended', 'true', 'and reads that it is suspended');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'admin.subscription_suspended'
  and org_id = tests.id('firm_a')), 1, 'the trail keeps it');

-- Taken back.
select tests.as_operator();
select is(admin.suspend_subscription(tests.id('firm_a'), false, 'O banco desfez a contestação'), 'resumed', 'taken back');
select is((admin.firms('suspended', '', 1) ->> 'matching')::int, 0, 'the tile lists nobody');
select tests.sign_out();
select is((select plan_key || ':' || source from core.firm_entitlements where org_id = tests.id('firm_a')),
  'banca:subscription', 'the firm holds its plan again');

-- The end the firm scheduled, and the money.
update billing.subscriptions set cancel_at = current_date + 20, cancel_reason = 'price' where id = tests.id('sub_a');
insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method, paid_on)
values (tests.id('firm_a'), tests.id('sub_a'), 'pay_1', 49900, current_date - 10, 'paid', 'pix', current_date - 10),
       (tests.id('firm_a'), tests.id('sub_a'), 'pay_0', 49900, current_date - 40, 'refunded', 'pix', current_date - 40);
insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider, first_due, paid_through)
values (tests.id('firm_b'), 'banca', 'monthly', 'pix', 49900, 'active', 'fake', current_date, current_date + 20);
insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method, paid_on)
select org_id, id, 'sim_1', 49900, current_date, 'paid', 'pix', current_date from billing.subscriptions where provider = 'fake';
select tests.as_operator();
select is((admin.firms('ending', '', 1) ->> 'matching')::int, 1, 'the list counts the end scheduled');
select is((admin.firms('ending', '', 1) -> 'rows' -> 0 ->> 'received_cents')::int, 49900, 'with what the firm paid');
select results_eq(
  $$ select (m ->> 'received_cents')::int, (m ->> 'returned_cents')::int, jsonb_array_length(m -> 'invoices')
     from admin.firm_money(tests.id('firm_a')) m $$,
  $$ values (49900, 49900, 2) $$, 'the money of A: received, given back and its charges');
select is((admin.firm_money(tests.id('firm_b')) ->> 'received_cents')::int, 0, 'a rehearsal brings no money');
select is(admin.firm_money(tests.id('firm_b')) -> 'invoices' -> 0 ->> 'simulated', 'true', 'and says it is one');
select ok(admin.firm_money(tests.id('firm_a'))::text !~ 'pay_|http', 'never the provider''s ids nor an address');

-- The entries and the operation.
select is(jsonb_array_length(admin.firm_access(tests.id('firm_a')) -> 'entries'), 1, 'A''s people alone');
select ok((admin.firm_access(tests.id('firm_a')) -> 'entries' -> 0 ->> 'count')::int >= 1, 'with their entries');
select results_eq(
  $$ select (o ->> 'areas')::int, (o ->> 'dead')::int, o -> 'connections' from admin.firm_operation(tests.id('firm_a')) o $$,
  $$ values (0, 0, '{}'::jsonb) $$, 'how A runs');
select tests.sign_out();

select * from finish();
