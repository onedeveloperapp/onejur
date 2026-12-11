-- The operator's overview (parity OP-004), with two firms and a third: the monthly revenue is the value sold of each
-- live subscription at the provider brought to a month (a yearly one by twelve), never one in memory; what was received
-- is the charges paid in 30 days and not returned; the counts of subscriptions, firms, people, accounts with no firm and
-- open invitations; the past-due warning agrees with the list of firms it opens; and only an operator reads it.
select plan(16);

select tests.two_firms();
select tests.operator();
select tests.keep('alone', tests.person('sozinha'));
select tests.keep('firm_c', tests.firm('Escritório de Teste C', tests.keep('person_c', tests.person('pessoa.c'))));
insert into core.firm_entitlements (org_id, plan_key, source)
select f, 'cortesia', 'founding' from unnest(array[tests.id('firm_a'), tests.id('firm_b'), tests.id('firm_c')]) f
on conflict (org_id) do nothing;
update auth.users set last_sign_in_at = now() - interval '2 days' where id = tests.id('person_a');
update auth.users set last_sign_in_at = now() - interval '20 days' where id = tests.id('person_b');
update auth.users set created_at = now() - interval '60 days' where id = tests.id('person_b');
update core.firms set created_at = now() - interval '60 days' where id = tests.id('firm_b');
insert into core.invitations (org_id, kind, email, role, firm_function, invited_by, expires_at) values
  (tests.id('firm_a'), 'join', 'convidada.a@exemplo.test', 'member', 'advogado', tests.id('person_a'),
   now() + interval '7 days'),
  (tests.id('firm_a'), 'join', 'vencida.a@exemplo.test', 'member', 'advogado', tests.id('person_a'),
   now() - interval '1 day');

insert into billing.plans (key, name, monthly_cents, yearly_cents, on_sale, limits, position) values
  ('escritorio', 'Escritório', 49900, null, true, '{}', 1),
  ('banca', 'Banca', 79900, 799000, true, '{}', 2);
insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider,
                                   provider_subscription_id, first_due, paid_through)
values (tests.id('firm_a'), 'escritorio', 'monthly', 'pix', 49900, 'active', 'asaas', 'sub_a', current_date - 40,
        current_date + 20),
       (tests.id('firm_b'), 'banca', 'yearly', 'credit_card', 799000, 'past_due', 'asaas', 'sub_b', current_date - 400,
        current_date - 35),
       (tests.id('firm_c'), 'escritorio', 'monthly', 'pix', 10000, 'active', 'fake', 'sub_c', current_date - 10,
        current_date + 20);
select tests.keep('sub_a', (select id from billing.subscriptions where provider_subscription_id = 'sub_a'));
select tests.keep('sub_c', (select id from billing.subscriptions where provider_subscription_id = 'sub_c'));
insert into billing.invoices (org_id, subscription_id, provider_charge_id, value_cents, due_date, status, method, paid_on)
values (tests.id('firm_a'), tests.id('sub_a'), 'pay_a_now', 49900, current_date - 10, 'paid', 'pix', current_date - 10),
       (tests.id('firm_a'), tests.id('sub_a'), 'pay_a_old', 49900, current_date - 40, 'paid', 'pix', current_date - 40),
       (tests.id('firm_a'), tests.id('sub_a'), 'pay_a_back', 49900, current_date - 5, 'refunded', 'pix', current_date - 5),
       (tests.id('firm_c'), tests.id('sub_c'), 'pay_c_now', 10000, current_date - 10, 'paid', 'pix', current_date - 10);

select tests.as_operator();
select is((admin.platform_numbers() ->> 'monthly_cents')::int, 49900 + 66583,
  'the monthly revenue is each live subscription at the provider by the month, a yearly one by twelve');
select is((admin.platform_numbers() ->> 'received_cents')::int, 49900,
  'what was received is the charges paid in 30 days, never one returned, older or in memory');
select is((admin.platform_numbers() ->> 'simulated')::int, 1, 'a live subscription in memory is counted apart');
select is((admin.platform_numbers() ->> 'active')::int, 2, 'the active subscriptions');
select is((admin.platform_numbers() ->> 'past_due')::int, 1, 'the firms past due');
select is((admin.platform_numbers() ->> 'firms')::int, 3, 'the firms');
select is((admin.platform_numbers() ->> 'firms_new')::int, 2, 'the firms new in 30 days');
select is((admin.platform_numbers() ->> 'firms_entered')::int, 1, 'the firms whose team signed in in 7 days');
select is((admin.platform_numbers() ->> 'people')::int, 4, 'the people, never the operator');
select is((admin.platform_numbers() ->> 'people_new')::int, 3, 'the people new in 30 days');
select is((admin.platform_numbers() ->> 'without_firm')::int, 2,
  'the accounts with no firm, as their list counts them (the operator among them)');
select is((admin.platform_numbers() ->> 'invitations')::int, 1, 'the open invitations, never one that expired');

-- The warning opens the list of firms past due, which counts the same.
select is((admin.firms('past_due', '', 1) -> 'totals' ->> 'past_due')::int, 1, 'the list''s tile counts the same firms');
select is(admin.firms('past_due', '', 1) -> 'rows' -> 0 ->> 'id', tests.id('firm_b')::text,
  'and lists the firm past due');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.platform_numbers() $$, '42501', null, 'a person of a firm reads no number');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.platform_numbers() $$, '42501', null, 'nor an operator at aal1');
select tests.sign_out();

select * from finish();
