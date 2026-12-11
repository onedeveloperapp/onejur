-- The firms whose plan should already have moved and has no job (ops.reconcile): a scheduled end that came, or a stored
-- end of what they may that passed.
create or replace function worker.reconcile_billing_settle() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('billing.settle', f.org_id::text, f.org_id, '{}'::jsonb, now()))::int
  from (
    select e.org_id from core.firm_entitlements e
    where e.source in ('subscription', 'courtesy') and coalesce(e.grace_until, e.valid_until) <= now()
    union
    select x.org_id from billing.subscriptions x
    where x.status = 'active' and x.cancel_at is not null and private.brasilia_start(x.cancel_at) <= now()
  ) f
  -- A job queued for later (a courtesy's end) is brought to now by private.enqueue; one due or running is enough.
  where not exists (select 1 from ops.jobs j where j.kind = 'billing.settle' and j.key = f.org_id::text
                    and j.run_at <= now())
$$;
