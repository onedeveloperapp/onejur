-- The operator's emergency script (parity OP-054; D4), with two firms: only postgres runs it, no role of the API, the
-- worker or the operator. It removes a locked-out operator's factors and sessions, only an operator's, with a reason,
-- on the trail by the system; and it gives the role only while no operator operates, never to a person of a firm.
select plan(17);

select tests.two_firms();
select tests.operator();
select tests.keep('loose', tests.person('sem.escritorio'));

select is_empty(
  $$ select p.proname || ' ' || r.rolname
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     cross join pg_roles r
     where n.nspname = 'private' and p.proname like 'emergency\_%'
       and r.rolname in ('anon', 'authenticated', 'operator', 'app_server', 'app_worker', 'service_role')
       and has_function_privilege(r.rolname, p.oid, 'execute') $$,
  'no role of the API, the worker or the operator runs the emergency script'
);
select tests.as_operator();
select throws_ok($$ select private.emergency_operator_factors('operadora@exemplo.test', 'Perdeu o aparelho') $$,
  '42501', null, 'not even an operator in the console');
select tests.sign_out();

-- ---------- A locked-out operator's factors ----------

select tests.keep('op_session', tests.sign_in(tests.id('operator')));
select tests.sign_out();
select throws_ok($$ select private.emergency_operator_factors((select email from auth.users where id = tests.id('operator')), 'curto') $$,
  '22023', 'reason_invalid', 'a reason under eight characters is refused');
select throws_ok($$ select private.emergency_operator_factors('ninguem@exemplo.test', 'Perdeu o aparelho no fim de semana') $$,
  'P0002', 'person_not_found', 'an address with no account is refused');
select throws_ok($$ select private.emergency_operator_factors((select email from auth.users where id = tests.id('person_a')), 'Perdeu o aparelho no fim de semana') $$,
  '42501', 'not_an_operator', 'a person of a firm is the console''s act, never this script''s');
select is(private.emergency_operator_factors(
    (select upper(email) from auth.users where id = tests.id('operator')), '  Perdeu o aparelho no fim de semana  '),
  '{"removed": 1, "sessions": 2}'::jsonb, 'the operator''s factor and both her sessions go, the address in any case');
select is((select count(*)::int from auth.mfa_factors where user_id = tests.id('operator')), 0, 'no factor is left');
select is((select count(*)::int from auth.sessions where user_id = tests.id('operator')), 0, 'nor a session');
select results_eq(
  $$ select actor_type, actor_id, entity_id, metadata ->> 'reason', metadata ->> 'removed', metadata ? 'run_by'
     from ops.audit_events where action = 'ops.emergency_factors_reset' $$,
  $$ values ('system', null::uuid, tests.id('operator')::text, 'Perdeu o aparelho no fim de semana', '1', true) $$,
  'on the trail by the system, with the reason, what it removed and who ran it'
);
select ok(exists (select 1 from ops.operators where user_id = tests.id('operator') and removed_at is null),
  'the person stays an operator, to register a new factor');

-- ---------- The first operator ----------

select throws_ok($$ select private.emergency_first_operator((select email from auth.users where id = tests.id('loose')), 'Segunda conta de operador') $$,
  '42501', 'operators_exist', 'while an operator operates, the role is given in the console');
update ops.operators set removed_at = now() where user_id = tests.id('operator');
select throws_ok($$ select private.emergency_first_operator((select email from auth.users where id = tests.id('loose')), 'curta') $$,
  '22023', 'note_invalid', 'a note under eight characters is refused');
select throws_ok($$ select private.emergency_first_operator((select email from auth.users where id = tests.id('person_a')), 'Primeira conta de operador') $$,
  '42501', 'operator_in_firm', 'never a person of a firm');
select is(private.emergency_first_operator((select email from auth.users where id = tests.id('loose')), 'Primeira conta de operador'),
  'given', 'with none left, the role is given by SQL');
select ok(exists (select 1 from ops.operators where user_id = tests.id('loose') and removed_at is null and added_by is null
  and note = 'Primeira conta de operador'), 'with no one who gave it, and the note');
select is((select actor_type from ops.audit_events where action = 'ops.emergency_operator_given'), 'system',
  'on the trail by the system');
select throws_ok($$ select private.emergency_first_operator((select email from auth.users where id = tests.id('operator')), 'De volta ao console') $$,
  '42501', 'operators_exist', 'and once there is one, the script gives no other');

select * from finish();
