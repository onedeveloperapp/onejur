-- A paper of a case written from the firm's own model (docs/PLANO.md F5; parity IA-053, CA-047), with two firms: the
-- worker reads the firm's default power of attorney (the case's module's first, then the general one) and none of
-- another firm's; it reads the claimant's facts a model's marks ask; what a mark lacks waits on the paper; the paper
-- is tried again once the firm changes its model; the model it was written from is kept on the paper.
select plan(8);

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
select worker.case_advance(tests.id('case_a'));
select tests.keep('paper', (select id from docs.case_papers where case_id = tests.id('case_a')));

select is(worker.paper_target(tests.id('paper')) -> 'firm_model', 'null'::jsonb,
  'without a model of its own, the platform''s text');
insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_b'), 'Procuração de outro escritório', 'procuracao', 'OUTORGANTE: [[OUTORGANTE]]. Outro.', true);
select is(worker.paper_target(tests.id('paper')) -> 'firm_model', 'null'::jsonb, 'never another firm''s model');
insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_a'), 'Procuração do escritório', 'procuracao', 'OUTORGANTE: [[OUTORGANTE]], contra [[RE]].', true)
returning tests.keep('model', id);
select is(worker.paper_target(tests.id('paper')) #>> '{firm_model,name}', 'Procuração do escritório',
  'the firm''s default power of attorney');
update core.people set marital_status = 'solteira', profession = 'professora'
where id = (select person_id from cases.parties where case_id = tests.id('case_a'));
select results_eq($$ select t #>> '{grantor,maritalStatus}', t #>> '{grantor,profession}'
                     from worker.paper_target(tests.id('paper')) t $$,
  $$ values ('solteira', 'professora') $$, 'with the facts a model''s marks ask');

select is(worker.paper_not_issued(tests.id('paper'), array['opponent'], null), 'incomplete',
  'what a mark of the model lacks waits on the paper');
select is(private.paper_ready(tests.id('paper')), false, 'nothing changed, nothing to try again');
update docs.models set body = 'OUTORGANTE: [[OUTORGANTE]].', updated_at = now() + interval '1 second'
where id = tests.id('model');
select is(private.paper_ready(tests.id('paper')), true, 'once the firm changes its model, it is tried again');

update docs.case_papers set state = 'issuing', missing = null where id = tests.id('paper');
select worker.paper_model_used(tests.id('paper'), 'escritorio-' || tests.id('model'));
select is((select model from docs.case_papers where id = tests.id('paper')), 'escritorio-' || tests.id('model'),
  'the model it was written from is kept on the paper');
