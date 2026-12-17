-- The fee contract a case's client signs beside the power of attorney (parity CA-047, FI fees), with two firms:
-- OneJur issues none while the firm has no contract model of its own, nor from another firm's; with one, a single
-- contract for the first claimant, written from that model; its waiting paper is tried again when the contract model
-- changes, never when the power of attorney's does; and the lawsuit is planned once every power of attorney is signed,
-- whatever the contract's state.
select plan(10);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
update cases.needs set state = 'accepted' where case_id = tests.id('case_a');

select is(worker.case_advance(tests.id('case_a')), 1, 'with no contract model of its own, the power of attorney only');
insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_b'), 'Contrato de outro escritório', 'contrato', 'CONTRATANTE: [[CONTRATANTE]].', true);
select is(worker.case_advance(tests.id('case_a')), 0, 'never from another firm''s contract');
insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_a'), 'Contrato do escritório', 'contrato', 'CONTRATANTE: [[CONTRATANTE]]. Honorários de 30%.', true)
returning tests.keep('contract_model', id);
select ok(worker.reconcile_case_advance() >= 1, 'the hourly net sees the contract owed');
select is(worker.case_advance(tests.id('case_a')), 1, 'with its own model, the contract is issued');
select is(worker.case_advance(tests.id('case_a')), 0, 'once');
select tests.keep('poa', (select id from docs.case_papers where case_id = tests.id('case_a') and kind = 'power_of_attorney'));
select tests.keep('contract', (select id from docs.case_papers where case_id = tests.id('case_a') and kind = 'fee_contract'));
select results_eq(
  $$ select t ->> 'kind', t #>> '{firm_model,name}' from worker.paper_target(tests.id('contract')) t $$,
  $$ values ('fee_contract', 'Contrato do escritório') $$, 'written from the firm''s contract');
select is(worker.paper_target(tests.id('poa')) -> 'firm_model', 'null'::jsonb,
  'the power of attorney never from the contract');

select worker.paper_not_issued(tests.id('contract'), array['grantor_address'], null);
insert into docs.models (org_id, name, document, body, is_default, updated_at)
values (tests.id('firm_a'), 'Procuração do escritório', 'procuracao', 'OUTORGANTE: [[OUTORGANTE]].', true,
        now() + interval '1 second');
select is(private.paper_ready(tests.id('contract')), false, 'a new power of attorney does not retry the contract');
update docs.models set body = 'CONTRATANTE: [[NOME]].', updated_at = now() + interval '2 seconds'
where id = tests.id('contract_model');
select is(private.paper_ready(tests.id('contract')), true, 'a changed contract does');

-- The power of attorney signed, the contract not: the lawsuit is planned.
select tests.keep('poa_file', (select r.file_id from worker.paper_reserve(tests.id('poa'), 4000) r));
select worker.file_measured(tests.id('poa_file'), repeat('a', 64), 4000, 'application/pdf', 1);
select worker.paper_issued(tests.id('poa'), tests.id('poa_file'), 'ABCDEFGHJKMN', 'Procuração · Caso 1');
insert into docs.signature_envelopes (org_id, case_id, paper_id, document_id, method, provider_id, state,
                                      signed_file_id, signed_at)
select x.org_id, x.case_id, x.id, x.document_id, 'simulador', 'sim-1', 'signed', tests.id('poa_file'), now()
from docs.case_papers x where x.id = tests.id('poa');
delete from ops.jobs where kind = 'lawsuits.plan';
select is(worker.reconcile_lawsuit_plan(), 1, 'the unsigned contract does not hold the lawsuit''s plan');

select * from finish();
