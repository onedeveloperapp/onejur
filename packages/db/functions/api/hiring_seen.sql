-- Whether who reads sees the hiring at all (parity TR-058, TR-067): who manages the selection, or who interviews for a
-- vacancy that is not closed. The tab Vagas of /equipe and its page ask it.
drop function if exists api.hiring_seen();
create function api.hiring_seen()
returns table (manages boolean, interviews int)
language sql stable security definer set search_path = ''
as $$
  select private.manages_hiring(),
    (select count(*)::int from work.vacancy_interviewers i join work.vacancies v on v.id = i.vacancy_id
     where i.user_id = auth.uid() and i.org_id = private.firm() and v.status <> 'closed')
  where auth.uid() is not null and private.firm() is not null and private.aal_ok()
$$;
