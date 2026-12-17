-- Who reaches each schema (docs/PLANO.md 4.2 and 4.3). Reaching a schema reads nothing by itself: every table
-- still has its own grant and its policy, and every function its own execute.
grant usage on schema api to authenticated, app_server;
grant usage on schema live to anon, authenticated;
grant usage on schema admin to operator;
-- The server reaches worker only for the vault's doors it is granted by name (grants/core/connections.sql): it seals a
-- token after a person connects an account, and reads one for a request.
grant usage on schema worker to app_worker, app_server;
-- custody (the vault's seals) is reached by no role: only definer functions enter it.
-- The helpers the policies call (private.firm(), private.aal_ok()) run as whoever reads.
grant usage on schema private to anon, authenticated, operator, app_server, app_worker;
-- The tables, under their policies, read by the invoker functions of api and live.
grant usage on schema core, billing, ops, ref, docs, msg, cases, lawsuits, work, filing, fin, mkt, site
  to authenticated, operator, app_server, app_worker;
-- ai: the firm reads its own readings of documents (ai.document_reads) under their policies; every other table of ai
-- has no grant to a person and is reached through definer functions.
grant usage on schema ai to authenticated;
