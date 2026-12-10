-- core.support_request is due for every open request whose firm has no line of it and no job for it (E: the hourly
-- net). The e-mails are reserved once per request and person, so a second run sends nothing twice.
create or replace function worker.reconcile_support_request() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('core.support_request', r.id::text, null, '{}'::jsonb))::int
  from ops.support_requests r
  where r.closed_at is null
    and not exists (
      select 1 from ops.attention a
      where a.org_id = r.org_id and a.kind = 'core.support_request' and a.subject_type = 'firm'
        and a.subject_id = r.org_id::text
    )
    and not exists (select 1 from ops.jobs j where j.kind = 'core.support_request' and j.key = r.id::text)
$$;
