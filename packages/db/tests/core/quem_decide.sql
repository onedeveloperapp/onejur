-- Who decides for a firm (parity ID-016; the owner, 2026-10-30), with two firms: a sócio; or who manages the firm
-- account, only where nobody is a sócio. Who manages never decides beside a sócio, and what waits for who decides is
-- shown to them alone.
select plan(17);

select tests.two_firms();
select tests.keep('admin_a', tests.person('admin.a'));
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('admin_a'), 'controladoria', 'admin');
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
update core.firms set setup_answered_at = now() where id = tests.id('firm_a');
insert into core.bar_registrations (user_id, uf, number, kind) values (tests.id('lawyer_a'), 'GO', '54321', 'principal');

-- A has a sócio: they decide, and who manages does not.
select tests.sign_in(tests.id('admin_a'));
select is(private.decides(), false, 'who manages does not decide beside a sócio');
select results_eq($$ select manages, decides from api.setup_view() $$, $$ values (true, false) $$, 'the setup says so');
select is((select bool_or(can_change) from api.firm_autonomy()), false, 'nor may they change what OneJur decides alone');
select throws_ok($$ select api.set_autonomy('document_check', 'approval') $$, '42501', 'not_allowed', 'and are refused');
select throws_ok(format('select api.set_signer(%L, true)', tests.id('lawyer_a')), '42501', 'not_allowed',
  'nor choose who signs');
select is((select count(*)::int from api.my_attention() where kind = 'core.setup_signer'), 0,
  'the missing signer does not wait for them');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(private.decides(), true, 'the sócio decides');
select is((select count(*)::int from api.my_attention() where kind = 'core.setup_signer'), 1,
  'the missing signer waits for the sócio');
select tests.sign_out();

-- Nobody is a sócio any more: who manages decides, and a lawyer does not.
update core.memberships set firm_function = 'advogado' where user_id = tests.id('person_a');
select tests.sign_in(tests.id('admin_a'));
select is(private.decides(), true, 'with no sócio, who manages decides');
select is((select count(*)::int from api.my_attention() where kind = 'core.setup_signer'), 1,
  'and the missing signer waits for them');
select is(api.set_signer(tests.id('lawyer_a'), true), 'changed', 'they choose who signs');
select is(api.set_autonomy('document_check', 'approval'), 'changed', 'and what OneJur decides alone');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is(private.decides(), false, 'a lawyer who does not manage never decides');
select throws_ok($$ select api.set_autonomy('document_check', 'auto') $$, '42501', 'not_allowed', 'and changes nothing');
select tests.sign_out();

-- The other firm's sócio is not A's.
select tests.sign_in(tests.id('person_b'));
select is(private.decides(), true, 'the sócio of B decides for B');
select throws_ok(format('select api.set_signer(%L, true)', tests.id('lawyer_a')), '22023', 'not_member', 'never for A');
select is((select count(*)::int from api.firm_autonomy() where chosen is not null), 0, 'and reads no choice of A');
select tests.sign_out();

select * from finish();
