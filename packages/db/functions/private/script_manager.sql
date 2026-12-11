-- Who may act on the scripts of the firm's areas (parity ID-036): a person of a firm, at aal2, never in a support
-- visit, who manages the firm account. Raises the refusal's code; answers the firm.
create or replace function private.script_manager() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return v_firm;
end
$$;
