-- The guard of every write of the hiring (parity TR-067 to TR-071): a person of a firm, never in a support visit, at
-- aal2; who manages the selection, or, for what a vacancy's own people do (move a candidate, correct a mark, comment),
-- who sees that vacancy. Answers the firm; refuses with a code the screens say: no_firm, in_visit, factor_due,
-- not_allowed.
create or replace function private.hiring_guard(p_vacancy uuid default null) returns uuid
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
  if not (case when p_vacancy is null then private.manages_hiring() else private.sees_vacancy(p_vacancy) end) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return firm;
end
$$;
