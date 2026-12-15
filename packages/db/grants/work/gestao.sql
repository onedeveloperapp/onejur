-- The firm's numbers, the control of its cases, the closing goals and the weekly summary (docs/PLANO.md F11; TR-051,
-- TR-052, TR-054 to TR-056, TR-080): the goals and the closings read by the firm's people under their policies through
-- the definer reads of api, never written but by a command or the worker; the summary's stop link answered by the
-- server's own role with the token of the address; the closings and the summary written by the worker.
grant select on work.closing_goals, cases.closings to authenticated;
-- Who reads the numbers and the control, asked by api.my_viewer on every request (the menu offers only what opens).
grant execute on function private.gestao_reads_numbers(), private.gestao_reads_control()
  to authenticated, app_server, app_worker;
grant execute on function api.gestao_numbers(boolean), api.gestao_margins(boolean),
  api.gestao_control_counts(uuid, boolean, jsonb), api.gestao_control_board(uuid, boolean, text), api.gestao_goals(),
  api.gestao_tests_cut(boolean),
  api.gestao_goal_save(uuid, date, date, uuid, text, int), api.gestao_goal_archive(uuid, boolean, text),
  api.weekly_digest_mine(), api.weekly_digest_set(boolean)
  to authenticated;
grant execute on function api.weekly_digest_link(text), api.weekly_digest_stop(text) to app_server;
grant execute on function worker.closing_facts(uuid), worker.closing_save(uuid, jsonb, bigint),
  worker.reconcile_closings(), worker.weekly_digest_owed(date, int), worker.weekly_digest_reserve(uuid, uuid, date, boolean),
  worker.weekly_digest_skip(date), worker.weekly_digest_read(bigint)
  to app_worker;
