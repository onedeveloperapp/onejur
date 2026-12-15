-- Who works on the firm's tasks (parity TR-027, TR-030): any person of the firm, at aal2, never in a support visit,
-- which only reads. Its board is seeded the first time. Raises the code a screen says; returns the firm.
create or replace function private.task_actor() returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  perform private.task_columns_seed(firm);
  return firm;
end
$$;
