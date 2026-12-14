-- lawsuits.read_course is due for every lawsuit in court with a number whose next reading's day came, or never read,
-- with no job, while the platform reads the course (I: at every tick).
create or replace function worker.reconcile_read_course() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.read_course', l.id::text, l.org_id))::int
  from lawsuits.lawsuits l
  left join lawsuits.course_reads r on r.lawsuit_id = l.id
  where coalesce((select private.knobs()) ->> 'court_tracking', 'on') = 'on'
    and l.cnj is not null and l.status = 'filed' and (r.lawsuit_id is null or r.next_at <= now())
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.read_course' and j.key = l.id::text)
$$;
