-- How many parts each view of the clients' parts holds (FI-065), from the same rows as the list.
drop function if exists api.fin_share_counts();
create or replace function api.fin_share_counts()
returns table (devidas bigint, atrasadas bigint, retidas bigint, repassadas bigint)
language sql stable security definer set search_path = ''
as $$
  select count(*) filter (where s.status = 'owed'),
         count(*) filter (where s.status = 'owed' and s.due_on < (now() at time zone 'America/Sao_Paulo')::date),
         count(*) filter (where s.status in ('held', 'minor')),
         count(*) filter (where s.status in ('paid', 'direct'))
  from fin.shares s
  where s.org_id = private.firm() and private.aal_ok() and private.finance_reads()
$$;
