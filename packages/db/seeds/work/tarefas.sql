-- The tasks and the POPs (docs/PLANO.md F11; TR-027 to TR-039, TR-A03, TR-A04): what a task asks of a person, with the
-- predicates of the hourly check (a person's task past its day, in the group "Atrasado"; a task of nobody, for who
-- decides for the firm); the actions of the trail; what OneJur does on its own (the POP of a case opened, the firm's
-- work of an area's script, a POP read from the firm's written procedure, a task proposed from a conversation); and the
-- numbers of the tasks (tasks): board_most the most open tasks the board draws at once, proposals_per_hour the most
-- proposals of a task from a conversation a firm asks in an hour.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('work.task_late', 'trabalho', 'tarefa', 'tarefas.attention_late', null, '{}', '/tarefas?ver=mine',
    'private.attention_task_late()'::regprocedure),
  ('work.task_unowned', 'trabalho', 'tarefa', 'tarefas.attention_unowned', null, array['decides'],
    '/tarefas?pessoa=ninguem', 'private.attention_task_unowned()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('work.task_created', array['person'], 'Escreveu uma tarefa.'),
  ('work.task_changed', array['person'], 'Mudou uma tarefa.'),
  ('work.task_moved', array['person'], 'Moveu uma tarefa de coluna.'),
  ('work.task_deleted', array['person'], 'Tirou uma tarefa do quadro.'),
  ('work.task_commented', array['person'], 'Comentou uma tarefa.'),
  ('work.task_columns_saved', array['person'], 'Mudou as colunas do quadro de tarefas.'),
  ('work.pop_saved', array['person'], 'Escreveu ou mudou um POP.'),
  ('work.pop_archived', array['person'], 'Arquivou um POP com o motivo.'),
  ('work.pop_applied', array['person'], 'Aplicou um POP a um prazo, a um caso ou à mão.'),
  ('work.pop_declined', array['person'], 'Disse que um prazo não usa POP.'),
  ('work.case_responsible_set', array['person'], 'Escolheu quem cuida de um caso.'),
  ('work.task_proposal_asked', array['person'], 'Pediu ao OneJur a proposta de uma tarefa a partir de uma conversa.'),
  ('work.pop_applied_by_one', array['system'], 'Aplicou o POP do escritório a um caso aberto, a uma admissão ou a uma saída.'),
  ('work.script_tasks_made', array['system'], 'Pôs no quadro o trabalho do escritório que o roteiro da área nomeia.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.work_kinds (kind, minutes, description, family, position) values
  ('work.pop_applied', 5, 'Aplicou um POP do escritório e pôs as tarefas dele no quadro.', 'escritorio', 910),
  ('work.script_tasks', 3, 'Pôs no quadro o trabalho do escritório que o roteiro da área nomeia.', 'escritorio', 920),
  ('work.pop_read', 15, 'Leu o procedimento escrito do escritório e propôs o POP.', 'escritorio', 930),
  ('work.task_proposed', 2, 'Propôs uma tarefa a partir de uma conversa.', 'atendimento', 90)
on conflict (kind) do update set minutes = excluded.minutes, description = excluded.description,
  family = excluded.family, position = excluded.position;

insert into ref.settings (key, value) values
  ('tasks', '{"board_most": 1000, "proposals_per_hour": 30}'::jsonb)
on conflict (key) do nothing;
