-- The firms whose books are open (fin.series, the daily round of FI-030): each gets one target and one write.
create or replace function worker.fin_series_firms() returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(s.org_id order by s.org_id), '{}')
  from fin.firm_settings s
  where s.opened_on is not null
$$;
