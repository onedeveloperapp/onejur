-- The accounts with no firm and the operator role (parity OP-006, OP-001), with two firms: only the operator at aal2
-- reads the accounts that founded or joined no firm, never a person of a firm, with the tiles counting the flags the
-- rows carry; another operator gives the role, with a note, only to an account with no firm and never to themself,
-- and takes it away, which closes the console and any visit of that operator at once.
select plan(21);

select tests.two_firms();
select tests.operator();
select tests.keep('alone', tests.person('sem.escritorio'));
select tests.keep('invited', tests.person('convidada.sem.escritorio'));
update auth.users set last_sign_in_at = now() - interval '1 day' where id = tests.id('invited');
select tests.keep('second', tests.person('segunda.operadora'));

-- ---------- Who reads ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.accounts() $$, '42501', null, 'a person of a firm reads no account');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.accounts() $$, '42501', 'not_operator', 'an operator at aal1 reads none');
select tests.sign_out();
select tests.as_operator();
select admin.invite_founder('convidada.sem.escritorio@exemplo.test', 'Escritório Esperado');
select throws_ok($$ select admin.accounts('estranho') $$, '22023', 'filter_invalid', 'an unknown filter is refused');

-- ---------- What it reads ----------

select results_eq(
  $$ select r ->> 'user_id' from jsonb_array_elements(admin.accounts() -> 'rows') r order by 1 $$,
  $$ select x::text from unnest(array[tests.id('operator'), tests.id('alone'), tests.id('invited'), tests.id('second')]) x
     order by 1 $$,
  'only the accounts with no firm, never a person of a firm'
);
select is(admin.accounts() -> 'totals', '{"all": 4, "waiting": 1, "never": 3, "operators": 1}'::jsonb,
  'the tiles count all, the waiting invitation, who never signed in and the operators');
select is((select count(*)::int from jsonb_array_elements(admin.accounts('waiting') -> 'rows')), 1,
  'the filter lists what its tile counts');
select is(admin.accounts('waiting') -> 'rows' -> 0 ->> 'invitations', '1', 'with the invitation addressed to it');
select is((select r ->> 'me' from jsonb_array_elements(admin.accounts('operators') -> 'rows') r), 'true',
  'the operator finds themself, marked');
select is((select count(*)::int from jsonb_array_elements(admin.accounts('all', 'convidada') -> 'rows')), 1,
  'a search finds by the e-mail');
select is((admin.accounts('all', 'ninguem assim') ->> 'matching')::int, 0, 'and finds nothing when nothing matches');

-- ---------- The operator role ----------

select throws_ok($$ select admin.set_operator(tests.id('second'), true, 'curto') $$, '22023', 'note_invalid',
  'a note under eight characters is refused');
select throws_ok($$ select admin.set_operator(tests.id('operator'), false, 'Saindo da operação') $$, '42501', 'act_self',
  'never from themself');
select throws_ok($$ select admin.set_operator(tests.id('person_a'), true, 'Para cuidar do suporte') $$, '42501',
  'operator_in_firm', 'never to a person of a firm');
select is(admin.set_operator(tests.id('second'), true, 'Segunda operadora, com outro aparelho (D4)'), 'changed',
  'the operator gives the role to an account with no firm');
select is(admin.set_operator(tests.id('second'), true, 'Segunda operadora, com outro aparelho (D4)'), 'unchanged',
  'giving it twice changes nothing');
select tests.sign_out();
select results_eq(
  $$ select added_by, note, removed_at is null from ops.operators where user_id = tests.id('second') $$,
  $$ values (tests.id('operator'), 'Segunda operadora, com outro aparelho (D4)', true) $$,
  'the row keeps who gave it and the note'
);
select tests.keep('second_session', tests.sign_in(tests.id('second')));
select set_config('role', 'operator', true);
select set_config('app.operator', 'on', true);
select is((admin.accounts() -> 'totals' ->> 'operators')::int, 2, 'the new operator reads the console');
select tests.sign_out();
insert into ops.support_visits (operator_id, operator_session, user_id, org_id, reason, ends_at)
values (tests.id('second'), tests.id('second_session'), tests.id('person_b'), tests.id('firm_b'), 'Ver um erro da agenda',
  now() + interval '30 minutes');
select tests.as_operator();
select is(admin.set_operator(tests.id('second'), false, 'Saiu da equipe da plataforma'), 'changed',
  'another operator takes the role away');
select tests.sign_out();
select is((select count(*)::int from ops.support_visits where operator_id = tests.id('second') and ended_at is null), 0,
  'which ends that operator''s visit');
select tests.sign_in(tests.id('second'));
select set_config('role', 'operator', true);
select set_config('app.operator', 'on', true);
select throws_ok($$ select admin.accounts() $$, '42501', 'not_operator', 'and closes the console to them');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action in ('admin.operator_given', 'admin.operator_taken')
  and actor_type = 'operator' and org_id is null), 2, 'both on the record, by the operator');

select * from finish();
