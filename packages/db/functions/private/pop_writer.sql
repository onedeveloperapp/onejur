-- Who writes the firm's POPs and names its board's columns (parity TR-028, TR-032): who decides for the firm (a sócio,
-- or who manages the account where nobody is a sócio) or the controladoria for the POPs; only who decides for the
-- columns. At aal2, never in a support visit. Raises the code a screen says; returns the firm.
create or replace function private.pop_writer(p_columns boolean default false) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
begin
  if not (private.decides() or (not coalesce(p_columns, false) and private.firm_function() = 'controladoria')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return firm;
end
$$;
