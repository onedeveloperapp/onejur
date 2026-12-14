-- The third way and what comes back (docs/PLANO.md F6; parity TB-080 to TB-083), with two firms: the sheet of who files
-- by hand is read by a person of the firm, never by another; a court's screen that asks the claimant's contact holds
-- the package until the case has it; a package ready for days reminds its lawyers once a round, on a business day; a
-- filing that came back waits for a person.
select plan(11);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name,
  opponent_doc)
values (tests.id('firm_a'), tests.id('case_a'), 'TJSP', 'juizado', 'São Paulo', 'plan', 'planned', now(),
  'Empresa Ré de Teste Ltda', '11222333000181')
returning tests.keep('lawsuit', id);
insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason, claim_cents)
select tests.id('lawsuit'), tests.id('firm_a'), p.id, 'adult', 500000 from cases.parties p where p.case_id = tests.id('case_a');
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'eproc', 'built',
        private.lawsuit_fingerprint(tests.id('lawsuit')), now(), 'protocolo-segura-v1')
returning tests.keep('pkg', id);

select tests.sign_in(tests.id('person_a'));
select is(api.package_sheet(tests.id('pkg')) ->> 'value_cents', '500000', 'the sheet says the value asked');
select is(api.package_sheet(tests.id('pkg')) -> 'codes' ->> 'class', '436', 'and the class by the CNJ''s code');
select is(jsonb_array_length(api.package_sheet(tests.id('pkg')) -> 'claimants'), 1, 'and who claims');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.package_sheet(tests.id('pkg')), null, 'another firm reads no sheet');
select tests.sign_out();

select is((worker.package_facts(tests.id('pkg')) ->> 'contactMissing')::boolean, true,
  'the eproc of TJSP holds a claimant with no e-mail and mobile');
update core.people set email = 'maria.teste@exemplo.test', phone = '5511988887777'
where id = (select person_id from cases.parties where case_id = tests.id('case_a') limit 1);
select is((worker.package_facts(tests.id('pkg')) ->> 'contactMissing')::boolean, false, 'and lets it go once they are here');

select is(extract(isodow from private.filing_wait_due('2099-01-02 12:00-03'::timestamptz, 1) at time zone
  'America/Sao_Paulo')::int between 1 and 5, true, 'a reminder falls on a business day');
select is(worker.package_holds_saved(tests.id('pkg'), '{}', 'protocolo-segura-v1'), 'ready', 'the package is ready');
select is(worker.package_wait_remind(tests.id('pkg')), 'not_due', 'and nobody is reminded before the days');
update filing.packages set ready_at = now() - interval '20 days' where id = tests.id('pkg');
select is(worker.package_wait_remind(tests.id('pkg')), 'told', 'after them, its lawyers are reminded');
select is((select count(*)::int from msg.notifications where kind = 'protocolo' and user_id = tests.id('person_a')
            and source_key like 'package_waits:%'), 1, 'once a round');

select * from finish();
