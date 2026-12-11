-- docs.signature_sync is due, besides the webhook and a person's ask, for every envelope still open that was not read
-- for a while (E: the hourly net, which is the poll of parity CA-049): every 6 hours at ZapSign and at the stand-in,
-- once a day at D4Sign, whose calls are few (ten an hour by default, CA-050).
create or replace function worker.reconcile_signature_sync() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.signature_sync', e.id::text, e.org_id, '{}'::jsonb))::int
  from docs.signature_envelopes e
  where e.state = 'open'
    and (e.checked_at is null
         or e.checked_at < now() - case when e.method = 'd4sign' then interval '1 day' else interval '6 hours' end)
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.signature_sync' and j.key = e.id::text)
$$;
