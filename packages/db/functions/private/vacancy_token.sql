-- The token of a vacancy's public link, while it is open, for who sees the vacancy (parity TR-067): kept as it is
-- because the firm publishes it (core.access_links.token), read here since nobody reads the links' table.
create or replace function private.vacancy_token(p_vacancy uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select l.token
  from work.vacancies v
  join core.access_links l on l.id = v.link_id and l.revoked_at is null
  where v.id = p_vacancy and v.status = 'open' and v.org_id = private.firm() and private.sees_vacancy(v.id)
$$;
