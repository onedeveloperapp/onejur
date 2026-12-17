-- Who acts on the firm's site as themself (parity MK-058, MK-059: a lawyer's yes to appear, the article they sign): a
-- person of the firm at aal2, never in a support visit, which only reads. Raises the code a screen says; returns the
-- firm.
create or replace function private.site_person() returns uuid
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
  return firm;
end
$$;
