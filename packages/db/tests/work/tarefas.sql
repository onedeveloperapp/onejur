-- The tasks and the POPs (docs/PLANO.md F11; parity TR-027 to TR-039, TR-A03, TR-A04, TR-A08), with two firms: the board
-- seeded once; a task written with its checklist, its limits held (a title over 160 refused, never cut), its history
-- and what it asks of its person when past its day; moved, done and commented with @ (the bell of a colleague of the
-- firm, never of another firm's); the columns named by who decides, and a column with tasks kept; the POPs written by
-- who decides or the controladoria, one in force per event; the POP of a case opened applied by OneJur once per case
-- with the days the worker counted, OneJur's step of telling the client a notice of the case and closing when sent; the
-- team's POPs put in motion by private.pop_apply_on once per person; the deadline's proposal applied or declined once;
-- the area's script's firm work on the board; the proposal from a conversation read by who asked; the Agenda's tasks;
-- a person who leaves leaving their tasks to nobody; and firm B reaching nothing of firm A's.
select plan(60);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
select tests.keep('person_d', tests.person('pessoa.d'));
select tests.member(tests.id('firm_a'), tests.id('person_d'), 'controladoria');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);

-- The board and a task (TR-027, TR-028, TR-030, TR-A08). The tables are read signed out: a person reads them only
-- through api.
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('task', api.task_save(null, jsonb_build_object('title', '  Ligar para a   cliente ', 'origin', 'case',
  'case_id', tests.id('case_a'), 'checklist', jsonb_build_array('Confirmar o endereço'))));
select is(jsonb_array_length(api.task_board('all', null) -> 'columns'), 4,
  'a firm''s board has four columns (founding a firm seeds them, and so does its first act on a task)');
select results_eq($$ select x ->> 'name', x ->> 'stage' from jsonb_array_elements(api.task_board('all', null) -> 'columns') x $$,
  $$ values ('A fazer', 'todo'), ('Fazendo', 'doing'), ('Revisão', 'review'), ('Feito', 'done') $$,
  'A fazer, Fazendo, Revisão and Feito, each of its stage');
select is(jsonb_array_length(api.task_board('all', null) -> 'cards'), 1, 'and the board draws it');
select throws_ok($$ select api.task_save(null, jsonb_build_object('title', repeat('a', 161))) $$, '22023', 'title',
  'a title over 160 letters is refused, never cut');
select lives_ok($$ select api.task_save(null, jsonb_build_object('title', repeat('a', 160))) $$,
  'one of 160 is kept: the form, the command and the column say the same limit');
select throws_ok($$ select api.task_save(null, jsonb_build_object('title', 'Notas longas', 'notes', repeat('n', 4001))) $$,
  '22023', 'notes', 'notes over 4.000 letters are refused');
select tests.sign_out();
select results_eq($$ select title, owner_id, origin, case_id from work.tasks where id = tests.id('task') $$,
  $$ values ('Ligar para a cliente', tests.id('person_a'), 'case', tests.id('case_a')) $$,
  'a task is written clean, of who wrote it by default, from its case');
select is((select count(*)::int from work.task_checklist_items where task_id = tests.id('task')), 1, 'with its checklist');
select is((select kind from ops.entity_events where entity_type = 'task' and entity_id = tests.id('task')::text
           order by id limit 1), 'task.created', 'the task''s history is on the timeline of the entity');

-- What a task asks of its person (TR-038).
select tests.sign_in(tests.id('person_a'));
select lives_ok(format($$ select api.task_save(%L, jsonb_build_object('owner_id', %L, 'due_on', %L)) $$,
  tests.id('task'), tests.id('person_c'), (current_setting('tests.today')::date - 1)::text), 'passed to a colleague, for yesterday');
select is((api.task_board('late', null) -> 'counts' ->> 'late')::int, 1, 'the board counts it among the late ones');
select tests.sign_out();
select results_eq($$ select for_user, late_at <= now() from ops.attention where kind = 'work.task_late' and subject_id = tests.id('task')::text $$,
  $$ values (tests.id('person_c'), true) $$, 'it waits for its person, late');
select is((select count(*)::int from private.attention_task_late() a where a.subject_id = tests.id('task')::text), 1,
  'and the hourly check''s predicate answers the same line');

-- Moved, done and commented (TR-029, TR-030).
select tests.keep('done_column', (select id from work.task_columns where org_id = tests.id('firm_a') and stage = 'done'));
select set_config('tests.columns_without_done', (
  select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'stage', stage) order by position)
  from work.task_columns where org_id = tests.id('firm_a') and stage <> 'done')::text, true);
select set_config('tests.columns_renamed', (
  select jsonb_agg(jsonb_build_object('id', id, 'name', case when stage = 'review' then 'Conferência' else name end,
                                      'stage', stage) order by position)
  from work.task_columns where org_id = tests.id('firm_a'))::text, true);
select tests.sign_in(tests.id('person_a'));
select is(api.task_move(tests.id('task'), tests.id('done_column'), null), 'done', 'a task moved to the done column');
select tests.keep('comment', api.task_comment_add(tests.id('task'), 'Feito, @Pessoa C', array[tests.id('person_c'), tests.id('person_b')]));
select tests.sign_out();
select results_eq($$ select done_at is not null, done_by from work.tasks where id = tests.id('task') $$,
  $$ values (true, tests.id('person_a')) $$, 'is done, by who moved it');
select is((select count(*)::int from ops.attention where subject_id = tests.id('task')::text), 0, 'and asks nobody anything');
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from jsonb_array_elements(api.task_board('all', null) -> 'cards') x
           where x ->> 'id' = tests.id('task')::text and x ->> 'column_id' = tests.id('done_column')::text), 1,
  'a task done this week stays on the board, in its done column');
select is((select count(*)::int from jsonb_array_elements(api.task_board('late', null) -> 'cards') x
           where x ->> 'id' = tests.id('task')::text), 0, 'never among the late ones');
select tests.sign_out();
select results_eq($$ select user_id, message_key, link from msg.notifications where source_key = 'task_comment:' || tests.id('comment')::text $$,
  $$ values (tests.id('person_c'), 'tarefas.bell.mention', '/tarefas?tarefa=' || tests.id('task')::text) $$,
  'a comment rings the colleague it names, with the task''s address, never a person of another firm');

-- The columns (TR-028).
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.task_columns_save(current_setting('tests.columns_without_done')::jsonb
                                                || '[{"name": "Pronto", "stage": "done"}]'::jsonb) $$,
  '22023', 'column_has_tasks', 'a column with tasks never leaves');
select is(api.task_columns_save(current_setting('tests.columns_renamed')::jsonb), 4, 'who decides for the firm names the columns');
select tests.sign_out();
select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.task_columns_save('[{"name": "A fazer", "stage": "todo"}, {"name": "Feito", "stage": "done"}]'::jsonb) $$,
  '42501', 'not_allowed', 'and nobody else');
select throws_ok($$ select api.pop_save(null, 'Abertura', 'case_opened', null, '[{"title": "Boas-vindas", "offset": "D+0", "who": "responsible"}]'::jsonb, null) $$,
  '42501', 'not_allowed', 'a lawyer writes no POP');
select tests.sign_out();

-- The POPs (TR-032) and the case's opening (TR-035, TR-A04).
select tests.sign_in(tests.id('person_d'));
select tests.keep('pop_open', api.pop_save(null, 'Boas-vindas ao cliente', 'case_opened', null, jsonb_build_array(
  jsonb_build_object('title', 'Conferir os documentos', 'offset', 'D+1u', 'who', 'function', 'function', 'controladoria',
                     'checklist', jsonb_build_array('Identidade', 'Endereço')),
  jsonb_build_object('title', 'Avisar o cliente', 'offset', 'D+2u', 'who', 'one', 'one_work', 'notify_client',
                     'message', 'Recebemos o seu caso e já estamos cuidando dele.')), null));
select throws_ok($$ select api.pop_save(null, 'Outra abertura', 'case_opened', null, '[{"title": "Ligar", "offset": "D+0", "who": "responsible"}]'::jsonb, null) $$,
  '22023', 'pop_in_force', 'the controladoria writes POPs, one in force for a case opened');
select throws_ok(format($$ select api.pop_save(null, 'Por pessoa', 'manual', null, '[{"title": "Ligar", "offset": "D+0", "who": "person", "user": "%s"}]'::jsonb, null) $$,
  tests.id('person_b')), '22023', 'step_person', 'a step of a person of another firm is refused');
select throws_ok($$ select api.pop_save(null, 'Peça', 'manual', null, '[{"title": "Escrever", "offset": "D+0", "who": "one", "one_work": "piece"}]'::jsonb, null) $$,
  '22023', 'step_one_work', 'OneJur''s piece only in a deadline''s POP');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_b2', (api.open_case(tests.id('area_a'),
  '{"full_name": "João Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'work.pop_on_case_open' and key = tests.id('case_b2')::text), 1,
  'opening a case asks OneJur for the POP of a case opened');
select is(worker.pop_on_case_open(tests.id('case_b2')), 1, 'which puts it in motion');
select is(worker.pop_on_case_open(tests.id('case_b2')), 0, 'once per case');
select tests.keep('run', (select id from work.pop_runs where case_id = tests.id('case_b2')));
select results_eq($$ select status, by_one, (select count(*)::int from ops.jobs j where j.kind = 'work.pop_apply' and j.key = tests.id('run')::text)
                    from work.pop_runs where id = tests.id('run') $$,
  $$ values ('pending', true, 1) $$, 'pending while the worker counts its days');
select is(jsonb_array_length(worker.pop_run_target(tests.id('run')) -> 'steps'), 2, 'the worker reads the steps');
select is(worker.pop_run_apply(tests.id('run'), jsonb_build_array(current_setting('tests.today'), current_setting('tests.today')),
  'tarefa-v1', null), 2, 'and makes a task of each step with the days the rule counted');
select results_eq($$ select status, rule_version from work.pop_runs where id = tests.id('run') $$,
  $$ values ('applied', 'tarefa-v1') $$, 'the run applied with the rule''s version');
select results_eq($$ select owner_id, by_one, offset_code, rule_version from work.tasks where pop_run_id = tests.id('run') and step_position = 1 $$,
  $$ values (tests.id('person_d'), false, 'D+1u', 'tarefa-v1') $$, 'a step of a function goes to the person of it');
select tests.keep('notify', (select id from work.tasks where pop_run_id = tests.id('run') and step_position = 2));
select results_eq($$ select by_one, own_work, owner_id is null, own_message from work.tasks where id = tests.id('notify') $$,
  $$ values (true, 'notify_client', true, 'Recebemos o seu caso e já estamos cuidando dele.') $$,
  'telling the client is OneJur''s own work, nobody''s task');
select is((select (x.params ->> 'text') from private.notice_candidates(tests.id('case_b2')) x where x.kind = 'notice.pop_step'),
  'Recebemos o seu caso e já estamos cuidando dele.', 'the client is told by the process notices, in the firm''s words');
insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence, state)
values (tests.id('firm_a'), 'notice.pop_step', 'whatsapp', 'case', tests.id('case_b2')::text,
        (select person_id::text from cases.parties where case_id = tests.id('case_b2') limit 1), tests.id('notify')::text, 'sending');
update ops.outbound_notices set state = 'sent' where kind = 'notice.pop_step' and occurrence = tests.id('notify')::text;
select is((select done_at is not null from work.tasks where id = tests.id('notify')), true, 'and the task closes once it is sent');

-- The team's POPs, put in motion by private.pop_apply_on (TR-061, TR-063: part pessoas calls it).
insert into work.pops (org_id, name, trigger, steps)
values (tests.id('firm_a'), 'Entrada na equipe', 'admission', '[{"title": "Criar o e-mail", "offset": "D+0", "who": "applier"}]');
select is(private.pop_apply_on(tests.id('firm_a'), 'admission', 'team_person', 'pessoa-1', current_setting('tests.today')::date), 1,
  'an admission puts the admission''s POP in motion');
select is(private.pop_apply_on(tests.id('firm_a'), 'admission', 'team_person', 'pessoa-1', current_setting('tests.today')::date), 0,
  'once per person');

-- The deadline's proposal (TR-034).
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'comum', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, trigger, start_on, origin, status, due_on, confirmed_on)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'replica', 'Réplica', 15, 'day',
        current_setting('tests.today')::date, 'person', 'open', current_setting('tests.today')::date + 20,
        current_setting('tests.today')::date + 20) returning tests.keep('deadline', id);
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, trigger, start_on, origin, status, due_on, confirmed_on)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'replica', 'Outra réplica', 15, 'day',
        current_setting('tests.today')::date, 'person', 'open', current_setting('tests.today')::date + 21,
        current_setting('tests.today')::date + 21) returning tests.keep('deadline2', id);
insert into work.pops (org_id, name, trigger, acts, steps)
values (tests.id('firm_a'), 'Réplica', 'deadline', array['replica'],
        '[{"title": "Ler a contestação", "offset": "D+1u", "who": "case_lawyer"}, {"title": "Revisar", "offset": "D-2u", "who": "responsible"}]')
returning tests.keep('pop_deadline', id);
select tests.sign_in(tests.id('person_c'));
select results_eq($$ select x ->> 'deadline_id', x #>> '{pop,name}', x ? 'calendar', jsonb_array_length(x -> 'owners')
                     from jsonb_array_elements(api.pop_proposals(array[tests.id('deadline')])) x $$,
  $$ values (tests.id('deadline')::text, 'Réplica', true, 2) $$,
  'a confirmed deadline proposes the POP of its act, with its place, its calendar and who each step is of');
select is(api.pop_apply(tests.id('pop_deadline'), null, tests.id('deadline'),
  jsonb_build_array(current_setting('tests.today'), current_setting('tests.today')), 'tarefa-v1') ->> 'tasks', '2',
  'who works the deadlines applies it');
select throws_ok(format($$ select api.pop_apply(%L, null, %L, '["2099-01-01", "2099-01-02"]'::jsonb, 'tarefa-v1') $$,
  tests.id('pop_deadline'), tests.id('deadline')), '22023', 'already_answered', 'one answer per deadline');
select is(api.pop_decline(tests.id('deadline2')), true, 'another deadline is told no POP');
select is(jsonb_array_length(api.pop_proposals(array[tests.id('deadline'), tests.id('deadline2')])), 0,
  'and an answered deadline proposes nothing');
select tests.sign_out();

-- The Agenda's calendar of tasks (TR-040), the case's card (TR-037) and a person who leaves (TR-038).
select is((select count(*)::int from jsonb_array_elements(private.agenda_items(tests.id('firm_a'), current_setting('tests.today')::date - 2,
  current_setting('tests.today')::date + 2, true) -> 'tasks') x where x ->> 'id' = tests.id('notify')::text), 0,
  'the Agenda draws the people''s tasks with a day, never OneJur''s own work');
select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.case_tasks(tests.id('case_b2')) -> 'one'), 0,
  'the case''s card keeps OneJur''s work on a line of its own (none left once it was told)');
select tests.sign_out();
delete from core.memberships where org_id = tests.id('firm_a') and user_id = tests.id('person_d');
select results_eq($$ select owner_id is null, (select count(*)::int from ops.attention a where a.kind = 'work.task_unowned'
                                              and a.subject_id = t.id::text)
                     from work.tasks t where t.pop_run_id = tests.id('run') and t.step_position = 1 $$,
  $$ values (true, 1) $$, 'who leaves the firm leaves their tasks to nobody, for who decides to give');

-- The firm's work of an area's script on the board (TR-036), once per step of a case.
insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
values (tests.id('firm_a'), tests.id('area_a'), 1, 'published',
  '{"tarefas": [{"chave": "conferir_contrato", "nome": "Conferir o contrato", "quem": "escritorio", "fase": "documentos", "tipos": []},
                {"chave": "mandar_extrato", "nome": "Mandar o extrato", "quem": "cliente", "fase": "documentos", "tipos": []}]}'::jsonb,
  now());
-- The case was opened before the firm's POP of a case opened existed (a day before, here): only the script applies.
update cases.cases set area_script_id = (select id from core.area_scripts where area_id = tests.id('area_a')),
  opened_at = now() - interval '1 day'
where id = tests.id('case_a');
select is(worker.pop_on_case_open(tests.id('case_a')), 1, 'the firm''s work of the area''s script goes to the board');
select results_eq($$ select title, script_key, owner_id from work.tasks where case_id = tests.id('case_a') and script_key is not null $$,
  $$ values ('Conferir o contrato', 'conferir_contrato', tests.id('person_a')) $$,
  'of who cares for the case, and what the client does stays out of it');
select is(worker.pop_on_case_open(tests.id('case_a')), 0, 'once per step of the case');

-- The task OneJur proposes from a conversation (TR-A03).
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-tarefas-a', null, '5562900000002', 'Simulador');
select tests.sign_out();
select set_config('app.actor', '', true);
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-tarefas-a', 'from', '5562999990002', 'providerMessageId', 'wamid.tarefas.1', 'kind', 'text',
  'body', 'Podem me ligar amanhã?', 'contactName', 'Maria Teste')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990002'));
select tests.sign_in(tests.id('person_c'));
select tests.keep('proposal', api.task_propose(tests.id('conv')));
select is(api.task_propose(tests.id('conv')), tests.id('proposal'), 'a person asks OneJur to propose a task, once while it waits');
select tests.sign_out();
select is(worker.task_proposal_target(tests.id('proposal')) #>> '{mensagens,0,texto}', 'Podem me ligar amanhã?',
  'the worker reads the conversation');
select is(worker.task_proposal_done(tests.id('proposal'),
  '{"title": "Ligar para a cliente", "notes": "", "dueOn": "", "checklist": []}'::jsonb, null, null), true,
  'the proposal is kept for the panel');
select tests.sign_in(tests.id('person_c'));
select is(api.task_proposal_view(tests.id('proposal')) #>> '{result,title}', 'Ligar para a cliente',
  'read by who asked for it');
select is(jsonb_array_length(api.conversation_tasks(tests.id('conv')) -> 'items'), 0, 'and nothing is a task before it is applied');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.task_proposal_view(tests.id('proposal')), null, 'nobody else reads it');
select tests.sign_out();

-- Firm B reaches nothing of firm A's.
select tests.sign_in(tests.id('person_b'));
select is((api.task_board('all', null) -> 'counts' ->> 'all')::int, 0, 'firm B''s board has none of firm A''s tasks');
select is(jsonb_array_length(api.task_board('all', null) -> 'cards'), 0, 'nor draws a done one of them');
select is(api.task_detail(tests.id('task')), null, 'nor reads one of them');
select throws_ok(format($$ select api.task_done(%L, true) $$, tests.id('task')), 'P0002', 'task_not_found',
  'nor moves one');
select tests.sign_out();
