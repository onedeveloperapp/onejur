-- The team of F1 (parity ID-016, ID-017, ID-019; D3, D5), with two firms: every person of a firm reads its people, who
-- manages it reads its open invitations and changes the team, the plan's seats hold at invite and at accept, the
-- titular is never removed and leaves only after transferring, who manages is told on the bell, and firm B neither
-- reads nor changes anything of A.
select plan(47);

select tests.two_firms();
select tests.keep('admin_a', tests.person('admin.a'));
select tests.keep('member_a', tests.person('membro.a'));
select tests.keep('member_a2', tests.person('membro.dois'));
select tests.keep('newcomer', tests.person('nova.pessoa'));
select tests.member(tests.id('firm_a'), tests.id('admin_a'), 'advogado', 'admin');
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'controladoria');
select tests.member(tests.id('firm_a'), tests.id('member_a2'), 'atendimento');
insert into core.firm_entitlements (org_id, plan_key, source, limits)
values (tests.id('firm_a'), 'cortesia', 'courtesy', '{"assentos_max": 5}');

-- Every person of A reads A's people, the titular first; B reads only its own; at aal1 nothing.
select tests.sign_in(tests.id('member_a'));
select is((select count(*)::int from api.my_team()), 4, 'a member of A reads the four people of A');
select is((select role::text from api.my_team() limit 1), 'owner', 'the titular comes first');
select is((select count(*)::int from api.my_team() where is_me), 1, 'the reader is marked as themself');
select is((select count(*)::int from api.team_invitations()), 0, 'a member reads no invitation');
select tests.sign_out();
select tests.sign_in(tests.id('member_a'), 'aal1');
select is((select count(*)::int from api.my_team()), 0, 'at aal1 the team reads nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.my_team()), 1, 'the titular of B reads only B');
select is((select seats_max from api.my_seats()), null, 'B has no plan written, so no seat line');
select tests.sign_out();

-- The seats: four people of five; one invitation fills the last, a second is refused, the same address replaced.
select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select members, invitations, seats_max, plan_name from api.my_seats() $$,
  $$ values (4, 0, 5, 'Cortesia'::text) $$,
  'the titular reads four people, no invitation, five seats, the plan'
);
select lives_ok($$ select * from api.invite('nova.pessoa@exemplo.test', 'member', 'advogado') $$, 'the fifth seat is invited');
select throws_ok($$ select * from api.invite('outra@exemplo.test', 'member', 'advogado') $$,
  '54000', 'seats_full', 'a sixth is refused: every seat is taken or invited');
select lives_ok($$ select * from api.invite('nova.pessoa@exemplo.test', 'member', 'socio') $$,
  'inviting the same address again replaces its invitation, within the seats');
select is((select count(*)::int from api.team_invitations()), 1, 'the titular reads the one open invitation');
select is((select firm_function::text from api.team_invitations()), 'socio', 'the open one is the replacement');
select tests.sign_out();

-- At accept, the seats are counted again with the person in: a ceiling lowered since refuses, restored lets in.
select tests.keep('newcomer_inv', (select id from core.invitations
  where email = 'nova.pessoa@exemplo.test' and accepted_at is null and revoked_at is null));
update core.firm_entitlements set limits = '{"assentos_max": 4}' where org_id = tests.id('firm_a');
select tests.sign_in(tests.id('newcomer'));
select throws_ok(
  format('select api.accept_invitation(%L)', tests.id('newcomer_inv')),
  '54000', 'seats_full', 'no seat left at accept: refused'
);
select tests.sign_out();
update core.firm_entitlements set limits = '{"assentos_max": 5}' where org_id = tests.id('firm_a');
select tests.sign_in(tests.id('newcomer'));
select is(
  api.accept_invitation(tests.id('newcomer_inv')),
  tests.id('firm_a'),
  'with the seat back, the invited person joins'
);
-- The welcome (parity ID-013): in their bell, new until they look, and one e-mail, once.
select is((select bell_new from api.my_frame()), 1, 'their bell rings once: the welcome');
select lives_ok($$ select api.bell_seen() $$, 'they look at the bell');
select is((select bell_new from api.my_frame()), 0, 'and nothing in it is new any more');
select tests.sign_out();
select is((select count(*)::int from ops.outbound_notices where kind = 'core.welcome' and recipient = tests.id('newcomer')::text
  and org_id = tests.id('firm_a')), 1, 'the welcome''s e-mail is reserved, once');
select tests.as_worker();
select results_eq(
  format('select email, firm_name, founded from worker.welcome_email(%L)', tests.id('newcomer')),
  $$ values ('nova.pessoa@exemplo.test', 'Escritório de Teste A', false) $$,
  'and reads who joined and where'
);
select tests.sign_out();

-- The function: who manages changes it; an admin only their own and plain members'; a member nobody's.
select tests.sign_in(tests.id('member_a'));
select throws_ok(format('select api.set_member_function(%L, %L)', tests.id('member_a2'), 'socio'),
  '42501', 'not_allowed', 'a member changes no function');
select tests.sign_out();
select tests.sign_in(tests.id('admin_a'));
select is(api.set_member_function(tests.id('member_a'), 'advogado'), 'changed', 'an admin changes a member''s function');
select is(api.set_member_function(tests.id('member_a'), 'advogado'), 'unchanged', 'the same function is unchanged');
select is(api.set_member_function(tests.id('admin_a'), 'socio'), 'changed', 'an admin changes their own');
select throws_ok(format('select api.set_member_function(%L, %L)', tests.id('person_a'), 'advogado'),
  '42501', 'only_owner_changes_managers', 'an admin does not change the titular''s');
select throws_ok(format('select api.set_member_function(%L, %L)', tests.id('person_b'), 'advogado'),
  '22023', 'not_a_member', 'a person of B is not a member here');
select tests.sign_out();

-- The role: the titular only; the titular's own moves by transfer.
select tests.sign_in(tests.id('admin_a'));
select throws_ok(format('select api.set_member_role(%L, %L)', tests.id('member_a'), 'admin'),
  '42501', 'not_allowed', 'an admin makes nobody an admin');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.set_member_role(tests.id('member_a'), 'admin'), 'changed', 'the titular makes a member an admin');
select throws_ok(format('select api.set_member_role(%L, %L)', tests.id('person_a'), 'member'),
  '22023', 'owner_is_transferred', 'the titular''s own role is not changed here');
select throws_ok(format('select api.set_member_role(%L, %L)', tests.id('member_a2'), 'owner'),
  '22023', 'role_invalid', 'nobody is made titular here');
select tests.sign_out();

-- Removing: an admin takes out plain members only; nobody removes themself; the titular is never removed.
select tests.sign_in(tests.id('admin_a'));
select throws_ok(format('select api.remove_member(%L)', tests.id('member_a')),
  '42501', 'only_owner_changes_managers', 'an admin does not remove another admin');
select throws_ok(format('select api.remove_member(%L)', tests.id('person_a')),
  '42501', 'owner_cannot_be_removed', 'the titular is never removed');
select throws_ok(format('select api.remove_member(%L)', tests.id('admin_a')),
  '22023', 'use_leave', 'nobody removes themself');
select lives_ok(format('select api.remove_member(%L)', tests.id('member_a2')), 'an admin removes a member');
select tests.sign_out();
select is((select count(*)::int from core.memberships where user_id = tests.id('member_a2')), 0, 'the member is out');
select results_eq(
  $$ select user_id from msg.notifications where message_key = 'identidade.bell.member_removed' order by user_id $$,
  $$ select unnest(array[tests.id('person_a'), tests.id('member_a')]) order by 1 $$,
  'the titular and the other admin are told; neither who removed nor who was removed'
);

-- Leaving: the titular transfers first; anybody else leaves, and who manages is told.
select tests.sign_in(tests.id('person_a'));
select throws_ok('select api.leave_firm()', '22023', 'owner_transfers_first', 'the titular cannot leave');
select tests.sign_out();
select tests.sign_in(tests.id('member_a'));
select lives_ok('select api.leave_firm()', 'an admin leaves');
select tests.sign_out();
select is((select count(*)::int from msg.notifications where message_key = 'identidade.bell.member_left'), 2,
  'the titular and the remaining admin are told');

-- The transfer: the titular only; the former titular stays as an admin; one titular after it.
select tests.sign_in(tests.id('admin_a'));
select throws_ok(format('select api.transfer_ownership(%L)', tests.id('admin_a')), '42501', 'not_allowed', 'an admin transfers nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok(format('select api.transfer_ownership(%L)', tests.id('newcomer')), 'the titular hands the firm to a member');
select tests.sign_out();
select set_eq(
  $$ select user_id, role::text from core.memberships where org_id = tests.id('firm_a') and role <> 'member' $$,
  $$ values (tests.id('newcomer'), 'owner'), (tests.id('admin_a'), 'admin'), (tests.id('person_a'), 'admin') $$,
  'the new titular, and the former one as an admin beside the other'
);
select is((select count(*)::int from msg.notifications where message_key = 'identidade.bell.made_owner' and user_id = tests.id('newcomer')), 1,
  'the new titular is told');

-- B is as it was, and the trail has each act of A.
select is((select count(*)::int from core.memberships where org_id = tests.id('firm_b')), 1, 'firm B is untouched');
select results_eq(
  $$ select action, count(*)::int from ops.audit_events
     where org_id = tests.id('firm_a') and action like 'core.member%' or action = 'core.ownership_transferred'
     group by action order by action $$,
  $$ values ('core.member_function_changed', 2), ('core.member_left', 1), ('core.member_removed', 1),
            ('core.member_role_changed', 1), ('core.ownership_transferred', 1) $$,
  'every change of the team is in the trail'
);
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.remove_member(%L)', tests.id('person_a')), '22023', 'not_a_member', 'B removes nobody of A');
select is((select count(*)::int from api.team_invitations()), 0, 'B reads none of A''s invitations');
select tests.sign_out();

select * from finish();
