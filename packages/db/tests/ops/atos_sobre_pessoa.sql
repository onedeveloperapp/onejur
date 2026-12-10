-- The operator's acts on a person (parity OP-014, OP-015), with two firms: only an operator at aal2, with a reason of
-- 8 to 500 characters, never on themself nor on another operator. Zeroing the second factor removes every factor and
-- ends the person's sessions, on the record with what it found and removed, and on the person's bell. Blocking marks
-- the account banned and ends its sessions in the same transaction, so the next request of the person is refused;
-- unblocking lifts it, and the person's next session passes again.
select plan(25);

select tests.two_firms();
select tests.operator();
select tests.keep('other_operator', tests.person('outra.operadora'));
insert into ops.operators (user_id) values (tests.id('other_operator'));
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'advogado');
select tests.keep('session_a', tests.sign_in(tests.id('member_a')));
select tests.sign_out();

-- ---------- Who may act ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.set_blocked(tests.id('member_a'), true, 'Conta usada por outra pessoa') $$, '42501',
  null, 'a titular never blocks as the operator');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.reset_factors(tests.id('member_a'), 'Perdeu o aparelho') $$, '42501', 'not_operator',
  'an operator at aal1 zeroes no factor');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.reset_factors(tests.id('member_a'), 'curto') $$, '22023', 'reason_invalid',
  'a reason under eight characters is refused');
select throws_ok($$ select admin.set_blocked(tests.id('member_a'), true, 'curto') $$, '22023', 'reason_invalid',
  'for blocking too');
select throws_ok($$ select admin.reset_factors(tests.id('operator'), 'Perdeu o aparelho') $$, '42501', 'act_self',
  'never the operator''s own factor');
select throws_ok($$ select admin.set_blocked(tests.id('operator'), true, 'Conta usada por outra pessoa') $$, '42501',
  'act_self', 'never the operator''s own account');
select throws_ok($$ select admin.reset_factors(tests.id('other_operator'), 'Perdeu o aparelho') $$, '42501',
  'act_operator', 'never another operator''s factor');
select throws_ok($$ select admin.set_blocked(tests.id('other_operator'), true, 'Conta usada por outra pessoa') $$,
  '42501', 'act_operator', 'never another operator''s account');
select throws_ok($$ select admin.set_blocked(gen_random_uuid(), true, 'Conta usada por outra pessoa') $$, 'P0002',
  'person_not_found', 'never a person who does not exist');

-- ---------- Zeroing the second factor ----------

select is(admin.reset_factors(tests.id('member_a'), 'Perdeu o aparelho no fim de semana'), 1,
  'the operator zeroes the member''s factor');
select tests.sign_out();
select is((select count(*)::int from auth.mfa_factors where user_id = tests.id('member_a')), 0, 'no factor is left');
select is((select count(*)::int from auth.sessions where user_id = tests.id('member_a')), 0, 'and no session');
select is((select count(*)::int from auth.mfa_factors where user_id = tests.id('person_a')), 1,
  'the titular keeps hers');
select results_eq(
  $$ select actor_type, metadata ->> 'found', metadata ->> 'removed', metadata ->> 'reason' from ops.audit_events
     where action = 'admin.factors_reset' $$,
  $$ values ('operator', '1', '1', 'Perdeu o aparelho no fim de semana') $$,
  'on the record, by the operator, with what it found and removed and the reason'
);
select is((select message_key from msg.notifications where user_id = tests.id('member_a') and kind = 'conta'),
  'identidade.factors_reset', 'the person reads it on the bell');
select tests.as_operator();
select is(admin.reset_factors(tests.id('member_a'), 'Perdeu o aparelho de novo'), 0,
  'a person with no factor has nothing to zero');

-- ---------- Blocking ----------

select tests.sign_out();
select tests.keep('session_b', tests.sign_in(tests.id('member_a'), 'aal1'));
select tests.sign_out();
select tests.as_operator();
select is(admin.set_blocked(tests.id('member_a'), true, 'Conta usada por outra pessoa'), 'changed',
  'the operator blocks the member');
select is(admin.set_blocked(tests.id('member_a'), true, 'Conta usada por outra pessoa'), 'unchanged',
  'blocking twice changes nothing');
select ok((admin.firm_account(tests.id('firm_a')) -> 'people') @> jsonb_build_array(jsonb_build_object(
  'user_id', tests.id('member_a'))) and exists (
    select 1 from jsonb_array_elements(admin.firm_account(tests.id('firm_a')) -> 'people') p
    where p ->> 'user_id' = tests.id('member_a')::text and p ->> 'banned_until' is not null),
  'the dossier reads the account blocked');
select tests.sign_out();
select is((select count(*)::int from auth.sessions where user_id = tests.id('member_a')), 0,
  'every session of it ended');
select tests.claims(tests.id('member_a'), tests.id('session_b'), 'aal1');
select is((select private.session_alive()), false, 'a token of the person is refused at its next request');
select tests.sign_out();
select tests.as_operator();
select is(admin.set_blocked(tests.id('member_a'), false, 'Era a própria pessoa'), 'changed', 'the operator unblocks');
select tests.sign_out();
select tests.keep('session_c', tests.sign_in(tests.id('member_a'), 'aal1'));
select is((select private.session_alive()), true, 'a new session of the person passes again');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action in ('admin.person_blocked', 'admin.person_unblocked')
  and actor_type = 'operator' and org_id = tests.id('firm_a')), 2, 'both on the record, in the firm''s trail');
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from ops.audit_events where action like 'admin.%'), 0,
  'firm B reads none of it');

select * from finish();
