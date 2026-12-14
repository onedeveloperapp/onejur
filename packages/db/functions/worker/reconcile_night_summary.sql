-- work.night_summary is due for every summary asked in the last ten minutes with no job (E: the hourly net; one older
-- is said as not written).
create or replace function worker.reconcile_night_summary() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('work.night_summary', s.id::text, s.org_id))::int
  from work.night_summaries s
  where s.state = 'asked' and s.asked_at > now() - interval '10 minutes'
    and not exists (select 1 from ops.jobs j where j.kind = 'work.night_summary' and j.key = s.id::text)
$$;
