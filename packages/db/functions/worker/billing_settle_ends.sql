-- The subscriptions of a firm whose scheduled end came and that the provider still holds: the worker ends each there
-- before worker.billing_settle closes them here.
create or replace function worker.billing_settle_ends(p_org uuid)
returns table (provider text, provider_subscription_id text)
language sql stable security definer set search_path = ''
as $$
  select x.provider, x.provider_subscription_id
  from billing.subscriptions x
  where x.org_id = p_org and x.status = 'active' and x.cancel_at is not null
    and private.brasilia_start(x.cancel_at) <= now() and x.provider_subscription_id is not null
$$;
