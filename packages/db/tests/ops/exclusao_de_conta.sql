-- The operator deletes an account (parity OP-016; D10), with two firms: only an operator at aal2, with the e-mail typed
-- again and a reason, never on themself, another operator or the titular of a firm with other people. The only person
-- of a firm takes the firm with her, after the provider ended its subscription, and its files go to the queue; a
-- person among others leaves and the firm stays; the platform's trail keeps the act without the address.
select plan(33);

select tests.two_firms();
select tests.operator();
select tests.keep('other_operator', tests.person('outra.operadora'));
insert into ops.operators (user_id) values (tests.id('other_operator'));
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'advogado');
select tests.keep('lone', tests.person('sem.escritorio'));
select tests.keep('solo', tests.person('titular.sozinha'));
select tests.keep('firm_s', tests.firm('Escritório Sozinho', tests.id('solo')));

insert into billing.plans (key, name, monthly_cents, yearly_cents, on_sale, limits, position) values
  ('exclusao', 'Escritório', 49900, null, true, '{"assentos_max": 5}', 1);
insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider,
    provider_subscription_id, first_due, paid_through)
values (tests.id('firm_s'), 'exclusao', 'monthly', 'pix', 49900, 'active', 'fake', 'sub_exclusao', current_date - 20,
    current_date + 10)
returning tests.keep('sub_s', id);
insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider,
    provider_subscription_id, first_due, paid_through)
values (tests.id('firm_b'), 'exclusao', 'monthly', 'pix', 49900, 'active', 'fake', 'sub_b', current_date - 20,
    current_date + 10);
select tests.keep('file_s', gen_random_uuid());
insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
values (tests.id('file_s'), tests.id('firm_s'), 'firm-files',
    'org/' || tests.id('firm_s') || '/upload/' || tests.id('file_s'), 'upload', 'procuracao.pdf', 'application/pdf',
    10, 'reserved', now() + interval '1 hour');
insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
select tests.id('firm_b'), 'firm-files', 'org/' || tests.id('firm_b') || '/upload/' || x, 'upload', 'b.pdf',
    'application/pdf', 10, 'reserved', now() + interval '1 hour'
from gen_random_uuid() x;
insert into core.invitations (org_id, kind, email, firm_function, expires_at)
values (tests.id('firm_s'), 'join', 'convidada.s@exemplo.test', 'advogado', now() + interval '7 days');
-- What each firm's trail holds before: one act of the member, one of the firm that goes, one of firm B.
insert into ops.audit_events (org_id, actor_id, actor_type, action, entity_type, entity_id)
values (tests.id('firm_a'), tests.id('member_a'), 'person', 'core.member_function_changed', 'person',
          tests.id('member_a')::text),
       (tests.id('firm_s'), tests.id('solo'), 'person', 'core.invitation_sent', 'invitation', 'x'),
       (tests.id('firm_b'), tests.id('person_b'), 'person', 'core.invitation_sent', 'invitation', 'y');

-- ---------- Who may delete ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.delete_account(tests.id('member_a'), 'membro.a@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  '42501', null, 'a titular never deletes as the operator');
select throws_ok($$ select admin.account_deletion(tests.id('member_a')) $$, '42501', null, 'nor reads the preview');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.delete_account(tests.id('member_a'), 'membro.a@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  '42501', 'not_operator', 'an operator at aal1 deletes nothing');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.delete_account(tests.id('member_a'), 'membro.a@exemplo.test', 'curto') $$,
  '22023', 'reason_invalid', 'a reason under eight characters is refused');
select throws_ok($$ select admin.delete_account(tests.id('operator'), 'operadora@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  '42501', 'act_self', 'never the operator''s own account');
select throws_ok($$ select admin.delete_account(tests.id('other_operator'), 'outra.operadora@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  '42501', 'act_operator', 'never another operator''s');
select throws_ok($$ select admin.delete_account(gen_random_uuid(), 'x@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  'P0002', 'person_not_found', 'never an account that does not exist');
select throws_ok($$ select admin.delete_account(tests.id('person_a'), 'pessoa.a@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  '42501', 'owner_with_others', 'never the titular of a firm with other people');
select throws_ok($$ select admin.delete_account(tests.id('member_a'), 'outra@exemplo.test', 'Pediu a exclusão por e-mail') $$,
  '22023', 'email_mismatch', 'the e-mail typed must be the account''s');

-- ---------- The preview ----------

select is(admin.account_deletion(gen_random_uuid()), null, 'an account that does not exist has no preview');
select is(admin.account_deletion(tests.id('person_a')) ->> 'refusal', 'owner_with_others',
  'the preview says why the titular is refused');
select is(admin.account_deletion(tests.id('member_a')) -> 'firm' ->> 'goes', 'false',
  'a member among others leaves the firm');
select results_eq(
  $$ select f ->> 'goes', (f ->> 'members')::int, s ->> 'id', (p ->> 'files')::int, (p ->> 'invitations')::int
     from admin.account_deletion(tests.id('solo')) p, jsonb_extract_path(p, 'firm') f, jsonb_extract_path(p, 'subscription') s $$,
  $$ values ('true', 1, tests.id('sub_s')::text, 1, 1) $$,
  'the only person takes the firm, with its subscription, its file and its invitation'
);
select is(admin.account_deletion(tests.id('lone')) -> 'firm', 'null'::jsonb, 'an account with no firm has none');

-- ---------- The provider first ----------

select results_eq(
  $$ select r ->> 'outcome', r -> 'subscription' ->> 'id'
     from admin.delete_account(tests.id('solo'), ' Titular.Sozinha@exemplo.test ', 'Pediu a exclusão por e-mail') r $$,
  $$ values ('end_subscription', tests.id('sub_s')::text) $$,
  'while the firm has a subscription in course, the call answers which, the e-mail read in any case'
);
select tests.sign_out();
select ok(exists (select 1 from auth.users where id = tests.id('solo')), 'and nothing was deleted');
select tests.as_operator();
select results_eq(
  $$ select r ->> 'outcome', r ->> 'firm', (r ->> 'files')::int
     from admin.delete_account(tests.id('solo'), 'titular.sozinha@exemplo.test', 'Pediu a exclusão por e-mail',
                               tests.id('sub_s')) r $$,
  $$ values ('deleted', 'deleted', 1) $$,
  'named as ended at the provider, the account goes with its firm'
);
select tests.sign_out();
select ok(not exists (select 1 from auth.users where id = tests.id('solo')), 'the account is gone');
select ok(not exists (select 1 from core.profiles where id = tests.id('solo')), 'and its profile');
select ok(not exists (select 1 from core.firms where id = tests.id('firm_s')), 'the firm is gone');
select is((select count(*)::int from billing.subscriptions where org_id = tests.id('firm_s')), 0,
  'with its subscription');
select is((select count(*)::int from ops.audit_events where org_id = tests.id('firm_s')), 0, 'and its trail');
select results_eq(
  $$ select org_id, payload ->> 'path' from ops.jobs where kind = 'ops.storage_remove' $$,
  $$ values (null::uuid, 'org/' || tests.id('firm_s') || '/upload/' || tests.id('file_s')) $$,
  'its file goes to the queue with no firm, the other firm''s stays'
);
select results_eq(
  $$ select org_id, actor_type, entity_id, metadata ->> 'reason', metadata ->> 'firm', metadata ->> 'subscription_ended',
            metadata ->> 'email_sha256' = encode(sha256(convert_to('titular.sozinha@exemplo.test', 'UTF8')), 'hex'),
            metadata::text like '%exemplo.test%', (metadata -> 'counts' ->> 'files')::int
     from ops.audit_events where action = 'admin.account_deleted' $$,
  $$ values (null::uuid, 'operator', tests.id('solo')::text, 'Pediu a exclusão por e-mail', 'deleted', 'fake', true,
             false, 1) $$,
  'the platform''s trail keeps the act, the reason and the counts, the address only as its hash'
);
select throws_ok($$ delete from ops.audit_events where action = 'admin.account_deleted' $$, '42501',
  'audit_append_only', 'the erasure ends with the deletion: the trail refuses a delete again');

-- ---------- A person among others, and one with no firm ----------

select tests.as_operator();
select is(admin.delete_account(tests.id('member_a'), 'membro.a@exemplo.test', 'Pediu a exclusão pelo escritório') ->> 'firm',
  'kept', 'a member among others is deleted and the firm stays');
select is(admin.delete_account(tests.id('lone'), 'sem.escritorio@exemplo.test', 'Pediu a exclusão por e-mail') ->> 'firm',
  'none', 'an account with no firm is deleted');
select tests.sign_out();
select ok(exists (select 1 from core.memberships where org_id = tests.id('firm_a') and user_id = tests.id('person_a')),
  'firm A keeps its titular');
select ok(not exists (select 1 from core.memberships where user_id = tests.id('member_a')), 'without the member');
select is((select actor_id from ops.audit_events where action = 'core.member_function_changed'), tests.id('member_a'),
  'firm A''s trail keeps what the member did, by her bare id');
select results_eq(
  $$ select org_id, actor_type, entity_id from ops.audit_events where action = 'core.member_account_deleted' $$,
  $$ values (tests.id('firm_a'), 'operator', tests.id('member_a')::text) $$,
  'and says in it that her account was deleted'
);
select is((select array_agg(metadata ->> 'firm' order by metadata ->> 'firm') from ops.audit_events
           where action = 'admin.account_deleted'), array['deleted', 'kept', 'none'],
  'each deletion on the platform''s trail with what became of the firm');
select results_eq(
  $$ select (select count(*)::int from core.memberships where org_id = tests.id('firm_b')),
            (select count(*)::int from billing.subscriptions where org_id = tests.id('firm_b') and status = 'active'),
            (select count(*)::int from docs.files where org_id = tests.id('firm_b')),
            (select count(*)::int from ops.audit_events where org_id = tests.id('firm_b')) $$,
  $$ values (1, 1, 1, 1) $$,
  'firm B is untouched'
);

select * from finish();
