-- Who reads the firm's tasks and POPs (parity TR-027: everyone of the firm; a support visit only reads): a person of
-- the firm at aal2. Returns the firm, or null for anybody else.
create or replace function private.task_reader() returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is not null and private.aal_ok() then private.firm() end
$$;
