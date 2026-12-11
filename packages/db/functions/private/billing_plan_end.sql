-- Until when a subscription holds its plan (parity ID-048, ID-052): with an end the firm scheduled, the start of that
-- day; active or past due, its grace (kept by the event that set it, else the paid time plus billing_grace_days, so a
-- charge's own day and the provider's late word fall inside it); ended, the start of the day its paid time ends; in
-- checkout or abandoned, never.
create or replace function private.billing_plan_end(p_subscription billing.subscriptions, p_grace interval)
returns timestamptz
language sql stable
as $$
  select case
    when p_subscription.status = 'active' and p_subscription.cancel_at is not null
      then private.brasilia_start(p_subscription.cancel_at)
    when p_subscription.status in ('active', 'past_due')
      then coalesce(p_subscription.grace_until, private.brasilia_start(p_subscription.paid_through) + p_grace)
    when p_subscription.status = 'canceled'
      then private.brasilia_start(p_subscription.paid_through)
  end
$$;
