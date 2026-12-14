-- lawsuits.hearing_brief is due for every hearing whose guide's day came, with no job (I: at every tick).
create or replace function worker.reconcile_hearing_brief() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.hearing_brief', h.id::text, h.org_id))::int
  from lawsuits.hearings h
  where h.status = 'scheduled' and h.starts_at > now() and h.starts_at < now() + interval '10 days'
    and worker.hearing_brief_target(h.id) is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.hearing_brief' and j.key = h.id::text)
$$;
