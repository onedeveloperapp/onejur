-- The import of a portfolio (docs/PLANO.md F3, pronto 5; parity CA-086 to CA-091), with two firms: who may bring one;
-- a batch's lines added a few at a time and its cases opened only once they all came; each lawsuit a case, in court or
-- ended, for the person it names (a CPF the firm has is that person, a client with no CPF the batch already brought
-- is the same person), with its lawsuit; a number the firm has never opened again; a line that cannot be written
-- refused with its code; the clients' data gone from the lines once done; the undo removing only what nobody touched;
-- a batch given up or forgotten when its days end; a batch left half done waiting for who began it; nothing across
-- firms.
select plan(47);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'atendimento');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'),
       (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

-- A lawsuit the firm already has, of a case opened by hand.
select tests.sign_in(tests.id('person_a'));
select tests.keep('hand', (api.open_case(tests.id('area_a'),
  '{"full_name": "Carlos Antigo Teste", "cpf": "111.444.777-35"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, origin)
values (tests.id('firm_a'), tests.id('hand'), '50007774720998090051', 'TJGO', 'filing');

-- ---------- Who may bring one ----------

select tests.sign_in(tests.id('person_c'));
select is((api.import_view() ->> 'can')::boolean, false, 'the attendance does not bring a portfolio');
select throws_ok($$ select api.import_start('Astrea', 'carteira.xlsx', 3) $$, '42501', 'import_not_allowed',
  'and is refused when it tries');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select is((api.import_view() ->> 'can')::boolean, true, 'a partner brings one');
select is(jsonb_array_length(api.import_view() -> 'courts'), 57, 'the courts a number may name come with the screen');
select is((api.import_view() -> 'areas' -> 0 ->> 'id')::uuid, tests.id('area_a'), 'and the areas a line may go to');
select is((api.import_view() -> 'limits' ->> 'rows_per_call')::int, 200, 'and the limits of the setting');
select throws_ok($$ select api.import_start(null, null, 0) $$, '22023', 'batch_empty', 'a batch of nothing is none');
select throws_ok($$ select api.import_start(null, null, 20001) $$, '22023', 'batch_too_large',
  'nor one above the most lines a batch holds');

-- ---------- A batch, its lines and its cases ----------

select tests.keep('batch', api.import_start('Astrea', 'carteira.xlsx', 6));
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'ops.import_expire' and key = tests.id('batch')::text), 1,
  'a batch is forgotten when its days end, unless written');
select tests.sign_in(tests.id('person_a'));
select is(api.import_add(tests.id('batch'), jsonb_build_array(
  jsonb_build_object('line', 2, 'cnj', '50001236020998090051', 'client_name', 'Joana Cliente Teste',
    'cpf', '52998224725', 'kind', 'juizado', 'court', 'TJGO', 'unit', '3º Juizado Especial Cível',
    'filed_on', '2026-08-03', 'closed', false, 'summary', 'Importado de Astrea · Pasta: A-12',
    'area_id', tests.id('area_a'), 'class_name', 'Procedimento do Juizado Especial Cível'),
  jsonb_build_object('line', 3, 'cnj', '10002348820998260100', 'client_name', 'Pedro Sem Cpf Teste',
    'kind', 'comum', 'closed', true, 'area_id', tests.id('area_a')),
  jsonb_build_object('line', 4, 'cnj', '00100015020995180001', 'client_name', 'pedro sem cpf teste',
    'kind', 'comum', 'closed', false, 'area_id', tests.id('area_a')))), 3, 'the lines come a few at a time');
select throws_ok(format('select api.import_commit(%L)', tests.id('batch')), '22023', 'batch_incomplete',
  'no case is opened before every line came');
select is(api.import_add(tests.id('batch'), jsonb_build_array(
  jsonb_build_object('line', 5, 'cnj', '50009993620996090001', 'client_name', 'Ana Eleitoral Teste',
    'area_id', tests.id('area_a')),
  jsonb_build_object('line', 6, 'cnj', '50007774720998090051', 'client_name', 'Carlos Antigo Teste',
    'area_id', tests.id('area_a')),
  jsonb_build_object('line', 7, 'cnj', '50008883120998090051', 'client_name', 'Rita Outra Area Teste',
    'area_id', tests.id('area_b')))), 6, 'until the batch holds them all');
select throws_ok(format('select api.import_add(%L, %L)', tests.id('batch'),
  jsonb_build_array(jsonb_build_object('line', 8, 'cnj', '1'))), '22023', 'too_many',
  'never more lines than the batch said');

select is(api.import_commit(tests.id('batch')),
  jsonb_build_object('done', true, 'counts', jsonb_build_object('lines', 6, 'pending', 0, 'created', 3, 'exists', 1,
    'refused', 2, 'kept', 0, 'reverted', 0)),
  'its cases are opened, the lawsuit the firm has found, and the lines that cannot be written refused');
select results_eq($$ select line, outcome, code from api.import_lines(tests.id('batch')) $$,
  $$ values (5, 'refused', 'court_not_known'), (6, 'exists', null), (7, 'refused', 'area_missing') $$,
  'each line that did not go as it was says why');
select is((select count(*)::int from cases.cases where org_id = tests.id('firm_a') and origin = 'import'), 3,
  'one case a lawsuit');
select results_eq($$ select c.stage, l.court, l.kind, c.case_type, l.filed_on
                     from cases.cases c join lawsuits.lawsuits l on l.case_id = c.id
                     where c.origin = 'import' order by c.number $$,
  $$ values ('filed', 'TJGO', 'juizado', 'Procedimento do Juizado Especial Cível', date '2026-08-03'),
            ('closed', 'TJSP', 'comum', null, null), ('filed', 'TRT18', 'comum', null, null) $$,
  'in court or ended as the old system said, with its lawsuit''s court, kind, class and day');
select isnt((select close_reason from cases.cases where origin = 'import' and stage = 'closed'), null,
  'an ended one says why it is closed');
select is((select count(distinct p.person_id)::int from cases.parties p join cases.cases c on c.id = p.case_id
           where c.origin = 'import'), 2, 'a client with no CPF the batch already brought is the same person');
select is((select funnel_stage from core.people where cpf = '52998224725'), 'client', 'and each is the firm''s client');
select is((select count(*)::int from ops.import_rows where batch_id = tests.id('batch') and data - 'cnj' <> '{}'::jsonb),
  0, 'once done, of each line only the number stays');
select tests.sign_out();
select results_eq($$ select c.stage, l.history_state, l.history_asked_by is null,
                            exists (select 1 from ops.jobs j where j.kind = 'lawsuits.djen_history' and j.key = l.id::text)
                     from cases.cases c join lawsuits.lawsuits l on l.case_id = c.id
                     where c.origin = 'import' order by c.number $$,
  $$ values ('filed', 'asked', true, true), ('closed', null, true, false), ('filed', 'asked', true, true) $$,
  'a lawsuit in course has its history in the DJEN asked by OneJur at once, an ended one waits for a lawyer (D31)');
select is((select count(*)::int from ops.jobs j join cases.cases c on c.id::text = j.key
           where j.kind = 'cases.state' and c.origin = 'import'), 3, 'each case''s state is computed');
select is((select count(*)::int from ops.audit_events where action = 'cases.import_written'), 1,
  'the batch done is on the trail');
select tests.sign_in(tests.id('person_a'));
select is(api.import_known(array['50001236020998090051', '50008883120998090051']), array['50001236020998090051'],
  'the screen knows which numbers the firm has');

-- ---------- The same lawsuit never twice ----------

select tests.keep('again', api.import_start(null, null, 1));
select api.import_add(tests.id('again'), jsonb_build_array(jsonb_build_object('line', 2,
  'cnj', '5000123-60.2099.8.09.0051', 'client_name', 'Joana Cliente Teste', 'area_id', tests.id('area_a'))));
select is(api.import_commit(tests.id('again')) -> 'counts' ->> 'exists', '1', 'a number the firm has is never opened again');

-- A line the screen read as one that does not go comes with its reason; one with a reason that is none is checked.
select tests.keep('told', api.import_start(null, null, 2));
select api.import_add(tests.id('told'), jsonb_build_array(
  jsonb_build_object('line', 2, 'cnj', '5000123-60.2099.8.09.0051', 'client_name', 'Joana', 'refused', 'duplicate'),
  jsonb_build_object('line', 3, 'cnj', '123', 'client_name', 'Joana Cliente Teste', 'refused', 'nada')));
select is((api.import_commit(tests.id('told')) -> 'counts' ->> 'refused')::int, 2, 'every line of the file is counted');
select results_eq(format('select line, code from api.import_lines(%L)', tests.id('told')),
  $$ values (2, 'duplicate'), (3, 'invalid_cnj') $$, 'each with the reason the screen read, or the one the database finds');
select tests.sign_out();

-- ---------- Nothing across firms ----------

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.import_view() -> 'batches'), 0, 'another firm sees none of its batches');
select throws_ok(format('select api.import_commit(%L)', tests.id('batch')), 'P0002', 'batch_not_found',
  'nor acts on them');
select is(api.import_known(array['50001236020998090051']), '{}'::text[], 'nor knows its lawsuits');
select is((select count(*)::int from lawsuits.lawsuits), 0, 'nor reads them');
select tests.sign_out();

-- ---------- The undo removes only what nobody touched ----------

-- The cases were opened an hour ago; someone made a client's link for the labour one since.
update ops.import_rows set decided_at = now() - interval '1 hour' where batch_id = tests.id('batch');
update cases.cases set updated_at = now() - interval '1 hour' where origin = 'import';
insert into ops.entity_events (org_id, entity_type, entity_id, kind, actor_type)
select org_id, 'case', id::text, 'case.link_made', 'person' from cases.cases c
where c.id = (select case_id from ops.import_rows where batch_id = tests.id('batch') and line = 4);

select tests.sign_in(tests.id('person_a'));
select is(api.import_revert(tests.id('batch')) -> 'counts',
  jsonb_build_object('lines', 6, 'pending', 0, 'created', 0, 'exists', 1, 'refused', 2, 'kept', 1, 'reverted', 2),
  'the undo removes the cases nobody touched and keeps the one touched');
select is((select count(*)::int from cases.cases where origin = 'import'), 1, 'one case stays');
select is((select count(*)::int from core.people where cpf = '52998224725'), 0,
  'a person the batch brought and nothing else names goes');
select is((select count(*)::int from core.people where full_name = 'Pedro Sem Cpf Teste'), 1,
  'one a kept case names stays');
select is((select count(*)::int from lawsuits.lawsuits where org_id = tests.id('firm_a')), 2,
  'the lawsuit the firm had and the kept one stay');
select is((select state from ops.import_batches where id = tests.id('batch')), 'reverted', 'the batch is undone');
select throws_ok(format('select api.import_revert(%L)', tests.id('batch')), '22023', 'batch_not_written',
  'and is not undone twice');

-- ---------- Given up, forgotten, half done ----------

select tests.keep('gone', api.import_start(null, null, 2));
select api.import_add(tests.id('gone'), jsonb_build_array(jsonb_build_object('line', 2, 'cnj', '1')));
select is(api.import_discard(tests.id('gone')), 'discarded', 'a batch not begun is given up');
select throws_ok(format('select api.import_discard(%L)', tests.id('again')), '22023', 'batch_not_open',
  'a batch written is undone, never given up');
select tests.keep('old', api.import_start(null, null, 1));
select tests.sign_out();
update ops.import_batches set expires_at = now() - interval '1 minute' where id = tests.id('old');
select is(worker.import_expire(tests.id('old')), 'expired', 'a batch never written is forgotten when its days end');
select is(worker.import_expire(tests.id('again')), 'nothing', 'a batch written never is');

update ref.settings set value = jsonb_set(value, '{rows_per_call}', '1') where key = 'import';
select tests.sign_in(tests.id('person_a'));
select tests.keep('half', api.import_start(null, null, 2));
select api.import_add(tests.id('half'), jsonb_build_array(jsonb_build_object('line', 2,
  'cnj', '50008883120998090051', 'client_name', 'Rita Teste', 'area_id', tests.id('area_a'))));
select api.import_add(tests.id('half'), jsonb_build_array(jsonb_build_object('line', 3,
  'cnj', '10002348820998260100', 'client_name', 'Rita Teste', 'area_id', tests.id('area_a'))));
select is((api.import_commit(tests.id('half')) ->> 'done')::boolean, false, 'a batch is written a few lines a call');
select is((select for_user from ops.attention where kind = 'cases.import_half' and subject_id = tests.id('half')::text),
  tests.id('person_a'), 'and while half done it waits for who began it');
select is((api.import_commit(tests.id('half')) ->> 'done')::boolean, true, 'the next call finishes it');
select is((select count(*)::int from ops.attention where kind = 'cases.import_half'), 0, 'and nothing waits any more');
select tests.sign_out();
