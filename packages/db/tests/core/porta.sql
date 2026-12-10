-- The door of F1 (parity ID-002, ID-015, ID-017, ID-018, OP-001; D3, D5), with two firms: the operator invites an
-- address to found a firm, and only the account whose confirmed address is the one invited, at aal2 and in no firm,
-- founds it; who manages a firm invites, and only the invited account joins; the link alone gives nothing; firm B never
-- sees what firm A sends; a session at aal1 reads nothing of a firm, with factor_due or factor_missing.
select plan(32);

select tests.two_firms();
select tests.operator();
select tests.keep('founder', tests.person('fundadora'));
select tests.keep('stranger', tests.person('outra.pessoa'));
select tests.keep('lawyer', tests.person('advogado.novo'));
select tests.keep('bare', tests.person('sem.fator', false));
select tests.keep('unconfirmed', tests.person('nao.confirmada'));
update auth.users set email_confirmed_at = null where id = tests.id('unconfirmed');

-- The trigger on auth.users gave each account its profile, with the name it was created with.
select is((select display_name from core.profiles where id = tests.id('founder')), 'Fundadora', 'a new account has its profile');

-- The operator, at aal2, invites the founder; at aal1, or as a person of a firm, it is refused.
select tests.as_operator('aal1');
select throws_ok($$ select * from admin.invite_founder('fundadora@exemplo.test', 'Escritório Exemplo') $$,
  '42501', 'not_operator', 'operator at aal1: refused');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from admin.invite_founder('fundadora@exemplo.test', 'Escritório Exemplo') $$,
  '42501', null, 'a person of a firm: no execute on admin');
select tests.sign_out();
select tests.as_operator();
create temp table founding as select * from admin.invite_founder(' Fundadora@Exemplo.test ', 'Escritório Exemplo');
grant select on founding to public;
select is((select count(*)::int from founding), 1, 'operator at aal2: the invitation and its token');
select is((select count(*)::int from admin.founding_invitations() where state = 'open'), 1, 'the operator lists the open invitation');
select tests.sign_out();
select is((select actor_type from ops.audit_events where action = 'core.founding_invited'), 'operator', 'the trail says the operator invited');
select is((select count(*)::int from ops.outbound_notices where kind = 'core.invitation' and subject_id = (select invitation_id::text from founding)), 1, 'its e-mail is reserved once');

-- The page by token, through the server's own role: the invitation, never anon.
select set_config('role', 'app_server', true);
select results_eq(
  $$ select kind::text, state, email, firm_name from api.invitation_preview((select token from founding)) $$,
  $$ values ('found', 'open', 'fundadora@exemplo.test', 'Escritório Exemplo') $$,
  'the page by token reads the invitation, its address in lower case'
);
select is((select count(*)::int from api.invitation_preview('not-a-token')), 0, 'a token that names nothing reads nothing');
select tests.sign_out();
select set_config('role', 'anon', true);
select throws_ok($$ select * from api.invitation_preview('x') $$, '42501', null, 'anon cannot read an invitation');
select tests.sign_out();

-- Founding asks the account invited, at aal2, with a confirmed address, in no firm.
select tests.sign_in(tests.id('founder'), 'aal1');
select throws_ok($$ select api.found_firm((select invitation_id from founding), 'Escritório Exemplo', 'socio') $$,
  '42501', 'factor_required', 'at aal1: the factor comes first (D3)');
select tests.sign_out();
select tests.sign_in(tests.id('stranger'));
select throws_ok($$ select api.found_firm((select invitation_id from founding), 'Escritório Exemplo', 'socio') $$,
  '42501', 'invitation_other_email', 'another account cannot found it');
select is((select count(*)::int from api.my_invitations()), 0, 'another account lists nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.found_firm((select invitation_id from founding), 'Escritório Exemplo', 'socio') $$,
  '23505', 'already_in_firm', 'a person in a firm cannot found another');
select tests.sign_out();
select tests.sign_in(tests.id('founder'));
select is((select count(*)::int from api.my_invitations() where kind = 'found'), 1, 'the founder lists the invitation to found');
select throws_ok($$ select api.found_firm((select invitation_id from founding), 'X', 'socio') $$,
  '22023', 'firm_name_invalid', 'a name of one letter is refused');
select tests.keep('firm_c', api.found_firm((select invitation_id from founding), 'Escritório Exemplo de Advocacia', 'socio'));
select results_eq(
  $$ select role::text, firm_function::text from core.memberships where user_id = tests.id('founder') $$,
  $$ values ('owner', 'socio') $$,
  'the founder is the titular, with the function chosen'
);
select is((select code from api.my_viewer()), 'ok', 'the founder reads their firm');
select results_eq(
  $$ select members, seats_max, plan_name from api.my_seats() $$,
  $$ values (1, 10, 'Cortesia'::text) $$,
  'the founded firm may what the founding plan gives (D5)'
);
select throws_ok($$ select api.found_firm((select invitation_id from founding), 'Outro', 'socio') $$,
  '23505', 'already_in_firm', 'founding twice is refused');
select tests.sign_out();
select set_config('role', 'app_server', true);
select is((select state from api.invitation_preview((select token from founding))), 'used', 'the page says the invitation was used');
select tests.sign_out();

-- Who manages firm A invites; a member does not; an admin only by the titular.
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'));
select tests.sign_in(tests.id('member_a'));
select throws_ok($$ select * from api.invite('advogado.novo@exemplo.test', 'member', 'advogado') $$,
  '42501', 'not_allowed', 'a member cannot invite');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from api.invite('advogado.novo@exemplo.test', 'owner', 'advogado') $$,
  '22023', 'role_invalid', 'nobody is invited as titular');
create temp table joining as select * from api.invite('advogado.novo@exemplo.test', 'member', 'advogado');
grant select on joining to public;
create temp table again as select * from api.invite('advogado.novo@exemplo.test', 'member', 'advogado');
grant select on again to public;
select is(
  (select count(*)::int from core.invitations where email = 'advogado.novo@exemplo.test' and revoked_at is null),
  1, 'inviting again replaces the open invitation'
);
select tests.sign_out();

-- Firm B never sees what firm A sent.
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from core.invitations), 0, 'B reads none of the invitations of A');
select throws_ok($$ select api.revoke_invitation((select invitation_id from again)) $$,
  '22023', 'invitation_not_open', 'B cannot revoke an invitation of A');
select tests.sign_out();

-- The replaced invitation no longer opens; the new one joins the lawyer to firm A, with the invitation's role.
select tests.sign_in(tests.id('lawyer'));
select throws_ok($$ select api.accept_invitation((select invitation_id from joining)) $$,
  '22023', 'invitation_revoked', 'the replaced invitation is refused');
select is(api.accept_invitation((select invitation_id from again)), tests.id('firm_a'), 'the lawyer joins firm A');
select results_eq(
  $$ select role::text, firm_function::text from core.memberships where user_id = tests.id('lawyer') $$,
  $$ values ('member', 'advogado') $$,
  'with the role and the function of the invitation'
);
select tests.sign_out();

-- An unconfirmed address, a session at aal1 without a factor, and the operator, who belongs to no firm.
select tests.sign_in(tests.id('unconfirmed'));
select is((select count(*)::int from api.my_invitations()), 0, 'an unconfirmed address lists nothing');
select tests.sign_out();
select tests.sign_in(tests.id('bare'), 'aal1');
select results_eq($$ select ok, code from api.my_viewer() $$, $$ values (false, 'factor_missing') $$,
  'no factor yet: my_viewer says factor_missing (D3)');
select tests.sign_out();
select tests.as_operator();
select set_config('role', 'authenticated', true);
select results_eq($$ select code, operator from api.my_viewer() $$, $$ values ('no_firm', true) $$,
  'the operator is in no firm, and my_viewer says operator');

select * from finish();
