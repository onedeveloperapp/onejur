-- The court's system by comarca (parity TB-017, TB-072, TB-A04; migration 0138), with two firms: a comarca's own change
-- of system from its day comes before its court's row; OneJur names it for a planned lawsuit; a person of the firm names
-- another the court has, with why, approved by them, and OneJur never names another over it; a package is built for the
-- lawsuit's system, reads that system's row and is built again when the system changes; nothing crosses firms.
select plan(21);

select is(private.court_system_on('TJRJ', 'juizado', 'Rio de Janeiro', '2026-12-09'), 'pje',
  'before its day, the small-claims courts of the Capital take new lawsuits on the PJe');
select is(private.court_system_on('TJRJ', 'juizado', 'Rio de Janeiro', '2026-12-10'), 'eproc', 'from 2026-12-10, on the eproc');
select is(private.court_system_on('TJRJ', 'juizado', ' rio de janeiro', '2026-12-16'), 'eproc',
  'whatever the case and the spaces of the name');
select is(private.court_system_on('TJRJ', 'juizado', 'Macaé', '2026-12-16'), 'eproc', 'Macaé since 2026-10-29');
select is(private.court_system_on('TJRJ', 'juizado', 'Angra dos Reis', '2026-12-16'), 'pje',
  'a comarca with no change of its own takes its court''s row');
select is(private.court_system_on('TJRJ', 'comum', 'Rio de Janeiro', '2026-12-16'), 'eproc', 'and the civil courts theirs');
select is((select s.kind from private.court_system_row('TJRJ', 'juizado', 'eproc') s), 'comum',
  'a small-claims lawsuit on the eproc reads the row of the court''s eproc, never the PJe''s limits');
select is((select s.max_file_bytes from private.court_system_row('TJRJ', 'juizado', 'pje') s), 1500000::bigint,
  'and one on the PJe reads the PJe''s');

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'court_system', 'approval');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJRJ', 'juizado', 'Rio de Janeiro', 'plan', 'planned', now())
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));

select private.lawsuit_derive(tests.id('lawsuit'));
select results_eq($$ select system, system_by, system_approved_at is null from lawsuits.lawsuits
                     where id = tests.id('lawsuit') $$,
  $$ values ('eproc', 'platform', true) $$, 'OneJur names the eproc for a small-claims lawsuit of the Capital');

select tests.sign_in(tests.id('person_a'));
select is((select jsonb_agg(x ->> 'system' order by x ->> 'system')
           from jsonb_array_elements(api.case_lawsuits(tests.id('case_a')) -> 'lawsuits' -> 0 -> 'systems') x),
  '["eproc", "pje"]'::jsonb, 'the lawsuit offers the systems its court has');
select throws_ok($$ select api.lawsuit_system_name(tests.id('lawsuit'), 'esaj', 'O tribunal não usa este') $$, '22023',
  'system_invalid', 'a system the court does not have is refused');
select throws_ok($$ select api.lawsuit_system_name(tests.id('lawsuit'), 'pje', ' ') $$, '22023', 'refuse_reason',
  'naming another says why');
select lives_ok($$ select api.lawsuit_system_name(tests.id('lawsuit'), 'pje', 'Distribuída por dependência no PJe') $$,
  'a person names another system the court has');
select tests.sign_out();
select results_eq($$ select system, system_by, system_approved_by from lawsuits.lawsuits where id = tests.id('lawsuit') $$,
  $$ values ('pje', 'person', tests.id('person_a')) $$, 'approved by them');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.system_approve'
            and subject_id = tests.id('lawsuit')::text), 0, 'and nothing waits for the approval');
select is((select a.metadata ->> 'reason' from ops.audit_events a
           where a.action = 'lawsuits.system_decided' and a.entity_id = tests.id('lawsuit')::text
             and (a.metadata ->> 'named')::boolean),
  'Distribuída por dependência no PJe', 'the trail keeps who named it and why');
select private.lawsuit_derive(tests.id('lawsuit'));
select is((select system from lawsuits.lawsuits where id = tests.id('lawsuit')), 'pje', 'OneJur never names another over it');

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.lawsuit_system_name(tests.id('lawsuit'), 'eproc', 'Outro escritório') $$, 'P0002',
  'lawsuit_not_found', 'another firm names nothing');
select tests.sign_out();

select tests.keep('package', private.package_start(tests.id('lawsuit'), true));
select is((select system from filing.packages where id = tests.id('package')), 'pje',
  'the package is built for the lawsuit''s system');
select set_config('tests.fingerprint', private.lawsuit_fingerprint(tests.id('lawsuit')), true);
update lawsuits.lawsuits set system = 'eproc' where id = tests.id('lawsuit');
select isnt(private.lawsuit_fingerprint(tests.id('lawsuit')), current_setting('tests.fingerprint'),
  'a package built for one system is not built for another');
select private.package_start(tests.id('lawsuit'), true);
select is((select system from filing.packages where id = tests.id('package')), 'eproc', 'and built again, it follows it');

select * from finish();
