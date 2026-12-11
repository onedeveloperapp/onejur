-- The firm of whoever manages its account (the owner or an admin), at aal2, for the subscription's commands (parity
-- ID-049 to ID-053), or an exception: no_firm (no firm, or aal1 with a factor) or not_allowed.
create or replace function private.billing_manager() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return firm;
end
$$;
