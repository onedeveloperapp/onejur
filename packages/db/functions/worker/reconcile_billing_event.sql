-- The provider's events kept and never applied, with no job (ops.reconcile, once an hour).
create or replace function worker.reconcile_billing_event() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('billing.event', r.id::text))::int
  from billing.webhook_inbox r
  where r.done_at is null
    and not exists (select 1 from ops.jobs j where j.kind = 'billing.event' and j.key = r.id::text)
$$;
