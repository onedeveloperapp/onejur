-- The filing in the setups (parity TB-110, TB-111), with two firms: "Como o escritório protocola" is done once who
-- decides said the ways (filing.firm_settings), "Como você protocola" once a partner or a lawyer said a way of theirs
-- (filing.lawyer_ways), each by the triggers in the same write; the person's filing profile asks the systems of their
-- states, none while nothing names a court with a system OneJur files on, and only then is their way owed
-- (settings-setup-5); a person who is no lawyer owes nothing of it; and nothing crosses firms. Before
-- the firm says its ways, by hand is the only one; an automated way is turned on, by the firm or by a lawyer, only with
-- the risk on the courts' screens read (filing_risk_unaware), and the record says so, with the term in force.
select plan(32);

select tests.two_firms();
select tests.operator();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('clerk_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('clerk_a'), 'atendimento');

select results_eq(
  $$ select org_id, subject_id from ops.attention where kind = 'core.setup_filing'
     and org_id in (tests.id('firm_a'), tests.id('firm_b')) order by org_id = tests.id('firm_b') $$,
  $$ values (tests.id('firm_a'), 'protocolo'), (tests.id('firm_b'), 'protocolo') $$,
  'each new firm owes how it files'
);
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.my_filing'), 0,
  'with no state of the firm nor a registration naming a court, nobody owes how they file yet');
insert into core.bar_registrations (user_id, uf, number) values (tests.id('lawyer_a'), 'SP', '54321');
select results_eq(
  $$ select for_user from ops.attention where org_id = tests.id('firm_a') and kind = 'core.my_filing' $$,
  $$ values (tests.id('lawyer_a')) $$,
  'the lawyer registered in São Paulo, whose eproc OneJur files on, owes how they file; the clerk does not'
);

-- Who decides says the firm's ways.
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.set_firm_filing_ways(array['browser']) $$, '42501', 'not_allowed',
  'a lawyer who is no partner does not say the firm''s ways');
select is(api.filing_profile() ->> 'firm_decided', 'false', 'and reads that nobody said them');
select is(api.filing_profile() -> 'firm_ways', '["hand"]'::jsonb, 'before the firm says its ways, by hand only');
select throws_ok($$ select api.set_my_filing_way('TJGO', 'projudi', 'browser', true) $$, '22023', 'way_not_allowed',
  'and no lawyer chooses an automated way before it');
select is(api.filing_profile() #> '{terms,firm}', 'null'::jsonb, 'with no term published, none goes with it');
select tests.sign_out();
-- The operator publishes the firm's filing term.
select tests.as_operator();
select admin.publish_consent_term('protocolo-escritorio', 'Termos do protocolo pelo escritório',
  'O escritório lê o risco na tela de cada tribunal antes de ligar uma forma automatizada.');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.filing_profile() #>> '{terms,firm,title}', 'Termos do protocolo pelo escritório',
  'the firm''s term in force goes with the profile');
select throws_ok($$ select api.set_firm_filing_ways(array['browser']) $$, '22023', 'filing_risk_unaware',
  'an automated way is turned on only with the risk read');
select lives_ok($$ select api.set_firm_filing_ways(array['browser'], true) $$, 'the partner says them, aware of the risk');
select set_config('tests.firm_term', api.filing_profile() #>> '{terms,firm,version}', true);
select lives_ok($$ select api.set_firm_filing_ways(array['browser']) $$, 'saying again what was on asks nothing more');
select is(api.filing_profile() -> 'firm_ways', '["browser", "hand"]'::jsonb, 'by hand always among them');
select ok((select done ? 'protocolo' from api.setup_view()), 'the firm''s step is done');
select tests.sign_out();
select results_eq(
  $$ select (e.metadata ->> 'aware')::boolean, e.metadata ->> 'terms_version' from ops.audit_events e
     where e.org_id = tests.id('firm_a') and e.action = 'filing.firm_ways' order by 1 desc $$,
  $$ values (true, current_setting('tests.firm_term')), (false, current_setting('tests.firm_term')) $$,
  'the record says who turned the way on was aware, with the version of the term in force'
);
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_filing'), 0,
  'and its line is gone');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_b') and kind = 'core.setup_filing'), 1,
  'B still owes its own');

-- The systems a lawyer is asked about.
select tests.sign_in(tests.id('person_a'));
select is(api.filing_profile() -> 'systems', '[]'::jsonb,
  'with no state named, no system: never every one OneJur knows');
select is(api.filing_profile() ->> 'owed', 'false', 'and no way of theirs is owed');
select lives_ok($$ select api.add_bar_registration('GO', '12345', 'principal') $$, 'the partner registers in GO');
select results_eq(
  $$ select x ->> 'key', x ->> 'chosen' from jsonb_array_elements(api.filing_profile() -> 'systems') x $$,
  $$ values ('TJGO:projudi', null::text) $$,
  'then the systems of their state, none chosen yet'
);
select is(api.filing_profile() ->> 'owed', 'true', 'and their way is owed');
select is(api.filing_profile() ->> 'said', 'false', 'they never said a way');
select throws_ok($$ select api.set_my_filing_way('TJGO', 'projudi', 'browser') $$, '22023', 'filing_risk_unaware',
  'a lawyer chooses OneJur''s browser only with the risk read');
select lives_ok($$ select api.set_my_filing_way('TJGO', 'projudi', 'browser', true) $$, 'and with it, chooses it');
select lives_ok($$ select api.set_my_filing_way('TJGO', 'projudi', 'hand') $$, 'they file by hand there');
select is(api.filing_profile() #>> '{systems,0,chosen}', 'hand', 'the profile reads their choice');
select tests.sign_out();
select results_eq(
  $$ select for_user from ops.attention where org_id = tests.id('firm_a') and kind = 'core.my_filing' $$,
  $$ values (tests.id('lawyer_a')) $$,
  'the partner no longer owes it; the lawyer still does'
);

-- Who is no lawyer reads the firm's ways alone.
select tests.sign_in(tests.id('clerk_a'));
select results_eq(
  $$ select (p ->> 'lawyer')::boolean, jsonb_array_length(p -> 'systems'), p -> 'extension' from api.filing_profile() p $$,
  $$ values (false, 0, 'null'::jsonb) $$,
  'a clerk is asked no system'
);
select tests.sign_out();

-- Nothing crosses firms.
select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select p ->> 'firm_decided', p ->> 'said' from api.filing_profile() p $$,
  $$ values ('false', 'false') $$,
  'B reads nothing of A''s ways'
);
select tests.sign_out();

-- A choice taken back makes it owed again; the hourly check agrees with the triggers.
delete from filing.lawyer_ways where user_id = tests.id('person_a');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.my_filing'), 2,
  'with no way of theirs, the partner owes it again');
select is(worker.attention_reconcile('core.my_filing'), 0, 'the check finds nothing to correct');

select * from finish();
