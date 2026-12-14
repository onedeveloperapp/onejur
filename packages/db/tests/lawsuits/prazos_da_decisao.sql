-- The deadlines a decision opens (docs/PLANO.md F6; parity TB-040), with two firms: a sentence of the small-claims
-- court opens the embargos and the recurso inominado, once per publication; the homologation of a settlement opens
-- only the embargos; the decision of the embargos reopens the appeal; accepting the decision takes away what OneJur
-- proposed and nobody confirmed.
select plan(7);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));

create function pg_temp.pub(p_hash text, p_category text) returns uuid language sql as $$
  insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, category,
    triaged_by, read_status)
  values (tests.id('firm_a'), p_hash, 'TJGO', '00000018820998090001', current_date, 'Intimação', 'Texto da decisão',
    tests.id('lawsuit'), tests.id('case_a'), p_category, 'platform', 'read')
  returning id
$$;
select tests.keep('pub1', pg_temp.pub('dec-1', 'decisao'));
select is(worker.outcome_saved(tests.id('pub1'), '[{"kind": "sentenca", "result": "procedente", "cents": 300000}]',
  'resultado-v1'), 1, 'a sentence is read');
select results_eq($$ select act from lawsuits.deadlines where publication_id = tests.id('pub1') order by act $$,
  $$ values ('embargos_declaracao'), ('recurso_inominado') $$, 'and opens the embargos and the recurso inominado');
select is(private.judgment_deadlines((select id from lawsuits.facts where publication_id = tests.id('pub1'))), 0,
  'once per publication');

select tests.keep('pub2', pg_temp.pub('dec-2', 'decisao'));
select is(worker.embargos_decided(tests.id('pub2')), 1, 'the decision of the embargos reopens the appeal');
select results_eq($$ select status from lawsuits.deadlines where publication_id = tests.id('pub1')
                     and act = 'recurso_inominado' $$, $$ values ('cancelled') $$, 'the old term goes');

select tests.keep('pub3', pg_temp.pub('dec-3', 'decisao'));
select worker.outcome_saved(tests.id('pub3'), '[{"kind": "acordo", "result": "acordo"}]', 'resultado-v1');
select results_eq($$ select act from lawsuits.deadlines where publication_id = tests.id('pub3') $$,
  $$ values ('embargos_declaracao') $$, 'a settlement homologated opens only the embargos');

select tests.keep('path', worker.paths_saved((select id from lawsuits.facts where publication_id = tests.id('pub1')),
  '[{"option": "aceitar", "grounds": [], "costs": null}]', 'aceitar', 'caminhos-v2'));
update lawsuits.deadlines set status = 'to_confirm' where publication_id = tests.id('pub1') and status = 'counting';
select tests.sign_in(tests.id('person_a'));
select api.judgment_path_decide(tests.id('path'), 'aceitar');
select tests.sign_out();
select is((select count(*)::int from lawsuits.deadlines where publication_id = tests.id('pub1')
            and status in ('counting', 'to_confirm')), 0, 'accepting the decision takes away what nobody confirmed');

select * from finish();
