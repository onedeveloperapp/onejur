-- The texts of a task and the executor's check, from the operator's console (parity IA-011, IA-029): read and written
-- at aal2 through admin alone; the job of the check reads its row, finishes it and is enqueued again by its net.
grant execute on function
  admin.ai_task(text),
  admin.write_prompt_version(text, text, text, text, text, int, text, jsonb, text),
  admin.ai_check(uuid)
to operator;
grant execute on function
  worker.reconcile_ai_check(),
  worker.ai_check_target(uuid),
  worker.ai_check_done(uuid, uuid, boolean, text)
to app_worker;
