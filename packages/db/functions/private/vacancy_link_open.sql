-- What a vacancy's public link opens (parity TR-068; docs/PLANO.md 4.3: the token resolved once): the open vacancy of
-- a live link of purpose `vacancy`, locked for the act, with the transaction's actor said as the person outside the
-- firm (app.actor client), as a client's link says it. Any token that opens nothing now (none, revoked, a vacancy
-- closed) is refused with the same code: link_closed.
create or replace function private.vacancy_link_open(p_token text) returns work.vacancies
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a record;
  v work.vacancies;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{20,64}$' then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  select * into a from private.access_link_resolve(p_token) x where x.purpose = 'vacancy';
  if not found then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  select * into v from work.vacancies x
  where x.id::text = a.subject_id and x.org_id = a.org_id and x.status = 'open' and x.link_id = a.id
  for update;
  if not found then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  perform set_config('app.actor', 'client', true);
  return v;
end
$$;
