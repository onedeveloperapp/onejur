-- The lawsuit as a record (docs/PLANO.md F6; parity TB-017 to TB-020), with two firms: OneJur names the court's system
-- and a person approves it where the firm keeps that a person's (TB-113), or not with why; the package waits for the approval; the unit comes when the comarca has
-- one of its kind; a lawsuit of an area waits for its class confirmed and its opposing party; the class a lawyer
-- confirmed serves the next lawsuit of the kind; nothing crosses firms.
select plan(12);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'court_system', 'approval');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into ref.court_units (court, comarca, kind, name) values ('TJGO', 'Comarca de Teste', 'juizado', 'Juizado de Teste')
on conflict do nothing;
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Comarca de Teste', 'plan', 'planned', now())
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));

select private.lawsuit_derive(tests.id('lawsuit'));
select results_eq($$ select system, unit, unit_by from lawsuits.lawsuits where id = tests.id('lawsuit') $$,
  $$ values ('projudi', 'Juizado de Teste', 'platform') $$, 'OneJur names the system and the only unit');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.system_approve'
            and subject_id = tests.id('lawsuit')::text), 1, 'the system waits for a person''s approval');
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.class_propose' and key = tests.id('lawsuit')::text), 1,
  'and the class of a lawsuit of an area is proposed by the worker');
select is((worker.package_facts(null) is null), true, 'no package, no facts');

insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'projudi', 'built',
        private.lawsuit_fingerprint(tests.id('lawsuit')), now(), 'protocolo-segura-v2')
returning tests.keep('pkg', id);
select results_eq($$ select (f ->> 'systemApproved')::boolean, (f ->> 'classConfirmed')::boolean,
                            (f ->> 'opponentMissing')::boolean
                     from (select worker.package_facts(tests.id('pkg')) as f) x $$,
  $$ values (false, false, true) $$, 'the package waits for the approval, the class and the opposing party');

select is(worker.class_saved(tests.id('lawsuit'), 'Procedimento do Juizado Especial Cível', 'Indenização por Dano Moral'),
  'proposed', 'OneJur proposes the class and the subject');
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.lawsuit_system_decide(tests.id('lawsuit'), true, null) $$, 'P0002', 'lawsuit_not_found',
  'another firm approves nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.lawsuit_system_decide(tests.id('lawsuit'), false, '') $$, '22023', 'refuse_reason',
  'not approving says why');
select lives_ok($$ select api.lawsuit_system_decide(tests.id('lawsuit'), true, null) $$, 'a person approves the system');
select lives_ok($$ select api.lawsuit_class_confirm(tests.id('lawsuit'), 'Procedimento do Juizado Especial Cível',
  'Indenização por Dano Moral') $$, 'a lawyer confirms the class');
select tests.sign_out();
select results_eq($$ select (f ->> 'systemApproved')::boolean, (f ->> 'classConfirmed')::boolean
                     from (select worker.package_facts(tests.id('pkg')) as f) x $$,
  $$ values (true, true) $$, 'the package goes on');

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Outra Comarca', 'plan', 'planned', now())
returning tests.keep('next', id);
select private.lawsuit_derive(tests.id('next'));
select is((select class_confirmed_at is not null from lawsuits.lawsuits where id = tests.id('next')), true,
  'the next lawsuit of the kind takes the class confirmed');

select * from finish();
