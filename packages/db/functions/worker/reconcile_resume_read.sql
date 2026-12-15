-- work.resume_read is due for every candidate on a vacancy whose résumé waits a reading with no job for it (E: the
-- hourly net under the candidacy's own enqueue).
create or replace function worker.reconcile_resume_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('work.resume_read', c.id::text, c.org_id, '{}'::jsonb, now()))::int
  from work.candidates c
  where c.reading = 'waiting' and c.vacancy_id is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'work.resume_read' and j.key = c.id::text)
$$;
