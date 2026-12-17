-- The firm's profile (parity ID-035): every person of a firm reads it at aal2; who manages the firm account asks
-- OneJur to write it again, approves a draft and writes over it. The job reads its target, records what came of it
-- and is enqueued again by its net.
grant execute on function api.personality_view() to authenticated;
grant execute on function api.ask_personality(text, text) to authenticated;
grant execute on function api.approve_personality(uuid) to authenticated;
grant execute on function api.save_personality(uuid, jsonb) to authenticated;
grant execute on function
  worker.personality_target(uuid),
  worker.personality_done(uuid, uuid, boolean, text, jsonb, jsonb, boolean),
  worker.reconcile_personality()
to app_worker;
