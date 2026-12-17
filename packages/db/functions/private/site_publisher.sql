-- Who publishes the firm's site and acts on it (parity MK-056 to MK-061; recommendation 1 of the canvas of the Site):
-- who manages the firm's account, or a partner (private.decides covers the firm with no partner), at aal2, never in a
-- support visit, which only reads. Raises the code a screen says; returns the firm.
create or replace function private.site_publisher() returns uuid
language plpgsql stable security definer set search_path = ''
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
  if not (private.firm_role() in ('owner', 'admin') or private.decides()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return firm;
end
$$;
