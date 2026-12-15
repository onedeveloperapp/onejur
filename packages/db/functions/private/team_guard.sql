-- The guard of every write of the team (parity TR-061 to TR-063): a person of a firm who manages its team, never in a
-- support visit, at aal2. Answers the firm; refuses with a code the screens say: no_firm, in_visit, factor_due,
-- not_allowed.
create or replace function private.team_guard() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if not private.team_manages() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return firm;
end
$$;
