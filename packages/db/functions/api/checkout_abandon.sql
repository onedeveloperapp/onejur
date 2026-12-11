-- Who manages the firm gives up a checkout nobody paid (parity ID-053), after the app ended it at the provider: the
-- subscription is abandoned and what it waited for closes. Returns abandoned or unchanged.
create or replace function api.checkout_abandon(p_subscription uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  s billing.subscriptions;
begin
  select * into s from billing.subscriptions x where x.id = p_subscription and x.org_id = firm for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.status = 'abandoned' then
    return 'unchanged';
  end if;
  if s.status <> 'checkout' then
    raise exception 'not_checkout' using errcode = '22023';
  end if;
  update billing.subscriptions x
  set status = 'abandoned', ended_at = now(), checkout_expires_at = null, updated_at = now()
  where x.id = s.id;
  perform private.attention_close('billing.checkout_pending', firm, 'subscription', s.id::text);
  perform private.record_audit('billing.checkout_abandoned', firm, 'subscription', s.id::text, '{}'::jsonb);
  perform private.usage_event('checkout.abandonado', firm);
  return 'abandoned';
end
$$;
