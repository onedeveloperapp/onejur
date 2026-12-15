-- The tasks and the POPs (docs/PLANO.md F11; TR-027 to TR-039, TR-A03, TR-A04, TR-A08): the board, the team's load, the
-- done ones, a task's panel, the POPs' page, the proposals on the deadlines, the case's card, a conversation's tasks,
-- the Hoje's card and a proposal from a conversation, read through api by the firm's people; the commands on tasks,
-- columns and POPs, the written procedure read and given back, who cares for a case and the proposal asked, through
-- api; the case's opening, the runs of the POPs and the proposals in the worker. No table is read directly.
grant execute on function
  api.task_board(text, text),
  api.task_load(),
  api.tasks_done(int),
  api.task_detail(uuid),
  api.pops_page(),
  api.pop_proposals(uuid[]),
  api.pop_apply_target(uuid, uuid, uuid),
  api.case_tasks(uuid),
  api.conversation_tasks(uuid),
  api.my_tasks_today(),
  api.task_proposal_view(uuid),
  api.task_save(uuid, jsonb),
  api.task_move(uuid, uuid, uuid),
  api.task_done(uuid, boolean),
  api.task_delete(uuid),
  api.task_checklist_save(uuid, uuid, text, boolean, boolean),
  api.task_comment_add(uuid, text, uuid[]),
  api.task_columns_save(jsonb),
  api.pop_save(uuid, text, text, text[], jsonb, uuid),
  api.pop_archive(uuid, text),
  api.pop_apply(uuid, uuid, uuid, jsonb, text),
  api.pop_decline(uuid),
  api.pop_read(uuid),
  api.pop_file_forget(uuid),
  api.case_responsible_set(uuid, uuid),
  api.task_propose(uuid)
  to authenticated;
grant execute on function
  worker.pop_on_case_open(uuid),
  worker.reconcile_pop_on_case_open(),
  worker.pop_run_target(uuid),
  worker.pop_run_apply(uuid, jsonb, text, text),
  worker.reconcile_pop_apply(),
  worker.task_proposal_target(uuid),
  worker.task_proposal_done(uuid, jsonb, text, uuid),
  worker.reconcile_task_from_conversation()
  to app_worker;
