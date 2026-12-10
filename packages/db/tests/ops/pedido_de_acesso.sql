-- The support's request for access (parity OP-019; D41), with two firms: only the operator at aal2 asks, with a reason
-- of 8 to 300 characters, never while the firm lets the support in; a new request replaces the open one; the request
-- reaches, as a line of attention and by e-mail once each, who manages the firm or is a sócio, never another lawyer
-- nor another firm; everyone of the firm reads it, never the operator's name; who decides answers "not now" or lets
-- the support in, and either closes it; the net puts back a request that reached no one.
select plan(44);

select tests.two_firms();
select tests.operator();
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'advogado');
select tests.keep('socio_a', tests.person('socia.a'));
select tests.member(tests.id('firm_a'), tests.id('socio_a'), 'socio');

-- ---------- The operator asks ----------

select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.request_support_access(tests.id('firm_a'), 'Ver o erro da agenda') $$, '42501', null,
  'a person of the firm never asks as the operator');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.request_support_access(tests.id('firm_a'), 'Ver o erro da agenda') $$, '42501',
  'not_operator', 'an operator at aal1 asks nothing');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.request_support_access(tests.id('firm_a'), 'curto') $$, '22023',
  'request_reason_invalid', 'a reason under eight characters is refused');
select throws_ok($$ select admin.request_support_access(tests.id('firm_a'), repeat('a', 301)) $$, '22023',
  'request_reason_invalid', 'and one over 300');
select throws_ok($$ select admin.request_support_access(gen_random_uuid(), 'Ver o erro da agenda') $$, 'P0002',
  'firm_not_found', 'never a firm that does not exist');
select ok(tests.keep('req1', admin.request_support_access(tests.id('firm_a'), 'Ver o erro da agenda')) is not null,
  'the operator asks firm A to let the support in');
select ok(tests.keep('req2', admin.request_support_access(tests.id('firm_a'), 'Ver por que a agenda não abre'))
  is not null, 'and asks again');
select tests.sign_out();
select results_eq(
  $$ select id, outcome from ops.support_requests where org_id = tests.id('firm_a') order by outcome nulls last $$,
  $$ values (tests.id('req1'), 'replaced'), (tests.id('req2'), null::text) $$,
  'the new request replaces the open one'
);
select is((select count(*)::int from ops.audit_events where action = 'support.access_requested' and actor_type = 'operator'),
  2, 'each on the record, by the operator');
select is((select count(*)::int from ops.jobs where kind = 'core.support_request' and org_id is null), 2,
  'each enqueues its sending, with no firm on the job');

-- One transaction is one instant: the earlier requests are brought back in time, as they would have been made.
update ops.support_requests set requested_at = now() - interval '2 hours' where id = tests.id('req1');
update ops.support_requests set requested_at = now() - interval '1 hour' where id = tests.id('req2');

-- ---------- It reaches who decides ----------

select is(worker.support_request_send(tests.id('req1')), 0, 'a replaced request reaches no one');
select is(worker.support_request_send(tests.id('req2')), 2, 'the open one is e-mailed to the titular and the sócia');
select is(worker.support_request_send(tests.id('req2')), 0, 'and never twice');
select results_eq(
  $$ select recipient from ops.outbound_notices where kind = 'core.support_request' order by recipient $$,
  $$ select x::text from unnest(array[tests.id('person_a'), tests.id('socio_a')]) x order by 1 $$,
  'to the titular and the sócia, never the lawyer'
);
select is((select count(*)::int from worker.support_request_email(tests.id('req2'), tests.id('member_a'))), 0,
  'the e-mail has nothing for a lawyer who does not decide');
select is((select reason from worker.support_request_email(tests.id('req2'), tests.id('socio_a'))),
  'Ver por que a agenda não abre', 'and the reason for the sócia');
select is((select count(*)::int from worker.support_request_email(tests.id('req1'), tests.id('person_a'))), 0,
  'nothing for a closed request');

select tests.sign_in(tests.id('person_a'));
select api.my_viewer();
select is((select place from api.my_attention() where kind = 'core.support_request'), '/settings/suporte',
  'the titular finds it waiting, opening the support''s page');
select is(api.support_access() -> 'request' ->> 'reason', 'Ver por que a agenda não abre', 'the firm reads the reason');
select ok(api.support_access()::text !~* 'operadora', 'never the operator''s name');
select tests.sign_out();
select tests.sign_in(tests.id('socio_a'));
select api.my_viewer();
select is((select count(*)::int from api.my_attention() where kind = 'core.support_request'), 1, 'the sócia too');
select tests.sign_out();
select tests.sign_in(tests.id('member_a'));
select api.my_viewer();
select is((select count(*)::int from api.my_attention() where kind = 'core.support_request'), 0,
  'a lawyer who does not decide finds nothing waiting');
select throws_ok($$ select api.decline_support_request() $$, '42501', 'not_allowed', 'nor answers it');
select is(api.support_access() -> 'request' ->> 'reason', 'Ver por que a agenda não abre', 'but reads it');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select api.my_viewer();
select is((select count(*)::int from api.my_attention()), 0, 'firm B finds nothing waiting');
select ok(api.support_access() -> 'request' = 'null'::jsonb, 'and reads no request');

-- ---------- The net and the hourly check ----------

select tests.sign_out();
select is((select count(*)::int from private.attention_support_request()), 1, 'the hourly check agrees: one firm waits');
delete from ops.attention where kind = 'core.support_request';
delete from ops.jobs where kind = 'core.support_request' and key = tests.id('req2')::text;
select is(worker.reconcile_support_request(), 1, 'the net puts back a request that reached no one');
select is(worker.reconcile_support_request(), 0, 'once');
select is(worker.support_request_send(tests.id('req2')), 0, 'sent again, it e-mails no one twice');
select is((select count(*)::int from ops.attention where kind = 'core.support_request' and org_id = tests.id('firm_a')),
  1, 'and the line is back');

-- ---------- Not now ----------

select tests.sign_in(tests.id('socio_a'));
select api.my_viewer();
select is(api.decline_support_request(), 'declined', 'the sócia answers not now');
select is(api.decline_support_request(), 'unchanged', 'and there is nothing left to answer');
select is((select count(*)::int from api.my_attention() where kind = 'core.support_request'), 0, 'the line goes');
select tests.sign_out();
select is((select outcome from ops.support_requests where id = tests.id('req2')), 'declined', 'closed as not now');
select is((select count(*)::int from ops.audit_events where action = 'support.request_declined' and actor_type = 'person'),
  1, 'on the record, by a person');

-- ---------- Letting the support in answers it ----------

select tests.as_operator();
select ok(tests.keep('req3', admin.request_support_access(tests.id('firm_a'), 'Ver o erro da agenda de novo'))
  is not null, 'the operator asks again');
select ok(admin.firm_account(tests.id('firm_a')) -> 'support_request' ->> 'closed_at' is null,
  'the dossier reads it open');
select tests.sign_out();
select worker.support_request_send(tests.id('req3'));
select tests.sign_in(tests.id('person_a'));
select api.my_viewer();
select ok(api.grant_support_access(4, '') is not null, 'the titular lets the support in');
select is((select count(*)::int from api.my_attention() where kind = 'core.support_request'), 0,
  'which answers the request');
select tests.sign_out();
select is((select outcome from ops.support_requests where id = tests.id('req3')), 'granted', 'closed as granted');
select is((select count(*)::int from private.attention_support_request()), 0, 'and nothing waits');
select tests.as_operator();
select throws_ok($$ select admin.request_support_access(tests.id('firm_a'), 'Ver o erro da agenda') $$, '22023',
  'support_already_allowed', 'nothing to ask while the firm lets the support in');
select is(admin.firm_account(tests.id('firm_a')) -> 'support_request' ->> 'outcome', 'granted',
  'the dossier reads how the last one closed');

select * from finish();
