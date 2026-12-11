-- core.data_request_due is due for every open request past its reminder with no job for it (I: at every tick).
create or replace function worker.reconcile_data_request_due() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('core.data_request_due', q.id::text, null, '{}'::jsonb, q.remind_at))::int
  from core.person_data_requests q
  where q.state = 'open' and q.reminded_at is null and q.remind_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'core.data_request_due' and j.key = q.id::text)
$$;
