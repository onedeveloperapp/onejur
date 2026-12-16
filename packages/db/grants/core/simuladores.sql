-- Whether the firm of a piece of work runs on the simulators (the user, 2026-12-16): read by the worker before it
-- picks a vendor or its stand-in (apps/web/src/infra/stand-in.ts).
grant execute on function worker.firm_stand_ins(uuid) to app_worker;
-- And for the person signed in, of their own firm alone.
grant execute on function api.firm_stand_ins() to authenticated;
