-- The firm's letterhead (parity ID-033): every person of the firm reads it; who manages the firm account sends,
-- confirms and removes it; the worker copies its paper.
grant select on core.firm_letterheads to authenticated;
grant execute on function api.set_firm_letterhead(uuid) to authenticated;
grant execute on function api.confirm_firm_letterhead() to authenticated;
grant execute on function api.remove_firm_letterhead() to authenticated;
grant execute on function api.firm_letterhead_view() to authenticated;
grant execute on function worker.letterhead_target(uuid) to app_worker;
grant execute on function worker.letterhead_paper_reserve(uuid, uuid, bigint) to app_worker;
grant execute on function worker.letterhead_converted(uuid, uuid, uuid, jsonb, text) to app_worker;
grant execute on function worker.reconcile_letterhead_convert() to app_worker;
