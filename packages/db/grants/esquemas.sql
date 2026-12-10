-- Who reaches each schema (docs/PLANO.md 4.2 and 4.3). Reaching a schema reads nothing by itself: every table
-- still has its own grant and its policy, and every function its own execute.
grant usage on schema api to authenticated, app_server;
grant usage on schema live to anon, authenticated;
grant usage on schema admin to operator;
grant usage on schema worker to app_worker;
-- The helpers the policies call (private.firm(), private.aal_ok()) run as whoever reads.
grant usage on schema private to anon, authenticated, operator, app_server, app_worker;
-- The tables, under their policies, read by the invoker functions of api and live.
grant usage on schema core, billing, ops, ref, docs, msg to authenticated, operator, app_server, app_worker;
