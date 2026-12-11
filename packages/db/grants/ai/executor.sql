-- Only the worker runs the AI layer's ledger (docs/PLANO.md 4.7): the reservation, a version by its id, the end of a
-- run, the provider's check and the retention of answers. No person and no screen reaches them; the firm's screens and
-- the operator's console read through their own functions.
grant execute on function
  worker.ai_reserve(uuid, text, text, text, text, bigint, uuid, text, text, uuid, uuid),
  worker.ai_version(uuid),
  worker.ai_finish(uuid, text, jsonb, text, text, int, int, int, int),
  worker.ai_provider_target(text),
  worker.ai_provider_checked(text, boolean, text),
  worker.ai_output_retention(int)
to app_worker;
