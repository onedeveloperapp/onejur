-- The firm on everything (docs/PLANO.md 4.2 and 4.3), with two firms: whoever belongs to A reads A and never B; the
-- second factor is asked of whoever has one; api.my_viewer() answers each state with its own code.
select plan(23);

select tests.two_firms();
select tests.keep('colleague_a', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('colleague_a'));
select tests.keep('guarded_a', tests.person('protegida.a', true));
select tests.member(tests.id('firm_a'), tests.id('guarded_a'), 'controladoria');
select tests.keep('loose', tests.person('sem.escritorio'));

-- A person of firm A, before the server's first statement: private.firm() falls back to the membership.
select tests.sign_in(tests.id('person_a'));
select is((select private.firm()), tests.id('firm_a'), 'A: the firm comes from the membership before my_viewer');
select is((select count(*)::int from core.memberships), 3, 'A: reads the three memberships of firm A');
select is((select count(*)::int from core.memberships where org_id = tests.id('firm_b')), 0, 'A: reads no membership of firm B');
select is((select count(*)::int from core.firms), 1, 'A: reads one firm');
select is((select id from core.firms), tests.id('firm_a'), 'A: and it is firm A');
select is((select count(*)::int from core.profiles where id = tests.id('person_b')), 0, 'A: does not read the profile of a person of B');
select is((select count(*)::int from core.profiles where id = tests.id('colleague_a')), 1, 'A: reads the profile of a colleague');
select results_eq(
  $$ select ok, code, org_id, role::text from api.my_viewer() $$,
  $$ values (true, 'ok', tests.id('firm_a'), 'owner') $$,
  'A: my_viewer answers ok, firm A, owner'
);
select is(current_setting('app.firm', true), tests.id('firm_a')::text, 'A: my_viewer wrote the firm into the transaction');
select throws_ok(
  $$ insert into core.memberships (org_id, user_id, firm_function) values (tests.id('firm_a'), tests.id('loose'), 'advogado') $$,
  '42501', null, 'A: a signed-in person writes no membership directly'
);

-- A person of firm B reads B only.
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from core.memberships), 1, 'B: reads the one membership of firm B');
select is((select org_id from api.my_viewer()), tests.id('firm_b'), 'B: my_viewer says firm B');

-- A verified factor and a session that did not use it: nothing of the firm, and the factor is due.
select tests.sign_out();
select tests.sign_in(tests.id('guarded_a'), 'aal1');
select is((select private.aal_ok()), false, 'guarded at aal1: the second factor is missing');
select is((select count(*)::int from core.memberships), 0, 'guarded at aal1: reads no membership');
select results_eq(
  $$ select ok, code, factor_due from api.my_viewer() $$,
  $$ values (false, 'factor_due', true) $$,
  'guarded at aal1: my_viewer says the factor is due'
);
select tests.sign_out();
select tests.sign_in(tests.id('guarded_a'), 'aal2');
select is((select count(*)::int from core.memberships), 3, 'guarded at aal2: reads firm A');
select is((select code from api.my_viewer()), 'ok', 'guarded at aal2: my_viewer says ok');

-- A person with no firm yet, a session gone, a ban and no claims at all.
select tests.sign_out();
select tests.sign_in(tests.id('loose'));
select is((select code from api.my_viewer()), 'no_firm', 'no firm yet: my_viewer says no_firm');
select is((select count(*)::int from core.memberships), 0, 'no firm yet: reads no membership');

select tests.sign_out();
select tests.claims(tests.id('person_a'), gen_random_uuid());
select is((select code from api.my_viewer()), 'session_ended', 'a session that does not exist: session_ended');

select tests.sign_out();
update auth.users set banned_until = now() + interval '1 day' where id = tests.id('colleague_a');
select tests.sign_in(tests.id('colleague_a'));
select is((select code from api.my_viewer()), 'session_ended', 'a banned person: session_ended on the next request');

select tests.sign_out();
select set_config('role', 'authenticated', true);
select is((select count(*)::int from core.memberships), 0, 'no claims: reads nothing');
select results_eq($$ select ok, code from api.my_viewer() $$, $$ values (false, 'no_session') $$, 'no claims: no_session');

select * from finish();
