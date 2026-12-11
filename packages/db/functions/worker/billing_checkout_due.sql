-- Whether a checkout reached its end unpaid, and what the provider holds of it (parity ID-053): the worker ends it
-- there before worker.billing_checkout_expire abandons it here.
create or replace function worker.billing_checkout_due(p_subscription uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('due', x.status = 'checkout' and x.checkout_expires_at <= now(),
                            'provider', x.provider, 'provider_subscription_id', x.provider_subscription_id)
  from billing.subscriptions x
  where x.id = p_subscription
$$;
