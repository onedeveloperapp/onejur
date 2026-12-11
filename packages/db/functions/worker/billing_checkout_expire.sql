-- A checkout nobody paid by checkout_expires_at is abandoned (billing.expire_checkout; parity ID-053), after the worker
-- ended it at the provider; one whose end moved is enqueued again. Returns abandoned, not_due or nothing.
create or replace function worker.billing_checkout_expire(p_subscription uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s billing.subscriptions;
begin
  select * into s from billing.subscriptions x where x.id = p_subscription for update;
  if s.id is null or s.status <> 'checkout' then
    return 'nothing';
  end if;
  if s.checkout_expires_at > now() then
    perform private.enqueue('billing.expire_checkout', s.id::text, s.org_id, '{}'::jsonb, s.checkout_expires_at);
    return 'not_due';
  end if;
  update billing.subscriptions x
  set status = 'abandoned', ended_at = now(), checkout_expires_at = null, updated_at = now()
  where x.id = s.id;
  perform private.attention_close('billing.checkout_pending', s.org_id, 'subscription', s.id::text);
  perform private.record_audit('billing.checkout_abandoned', s.org_id, 'subscription', s.id::text,
    jsonb_build_object('by', 'expiry'));
  perform private.usage_event('checkout.abandonado', s.org_id);
  return 'abandoned';
end
$$;
