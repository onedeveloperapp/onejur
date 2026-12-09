-- The firm of whoever reads (docs/PLANO.md 4.2): the transaction's setting when the server wrote it (api.my_viewer()),
-- otherwise the firm of auth.uid()'s membership. Plain SQL with no SET, so a policy calls it once per query as
-- (select private.firm()). A request that forgot its claims reads nothing: both are null.
create or replace function private.firm() returns uuid
language sql stable
as $$
  select coalesce(nullif(current_setting('app.firm', true), '')::uuid, private.firm_of_user())
$$;
