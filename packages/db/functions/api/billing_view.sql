-- The firm's plan and payments (parity ID-055, ID-057), one read: everyone of the firm reads the plan it has now; who
-- manages the account also reads the subscription (with the provider's ids, which the server's actions need and the
-- page never draws), the charge open to pay, the last 24 charges, the billing profile and the plans on sale.
create or replace function api.billing_view() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  manages boolean;
  grace interval := make_interval(days => coalesce((private.knobs() ->> 'billing_grace_days')::int, 7));
  result jsonb;
  s billing.subscriptions;
  ended billing.subscriptions;
begin
  -- Read beside the viewer in one pipeline: a person with no firm, or at aal1 with a factor, reads nothing here.
  if auth.uid() is null or firm is null or not private.aal_ok() then
    return null;
  end if;
  manages := private.firm_role() in ('owner', 'admin');
  select jsonb_build_object(
           'key', e.plan_key, 'name', p.name, 'source', e.source, 'limits', e.limits,
           'valid_until', e.valid_until, 'grace_until', e.grace_until)
  into result
  from core.firm_entitlements e join billing.plans p on p.key = e.plan_key
  where e.org_id = firm;
  result := jsonb_build_object('can_manage', manages, 'plan', result);
  if not manages then
    return result;
  end if;

  select * into s from billing.subscriptions x
  where x.org_id = firm and x.status in ('checkout', 'active', 'past_due');
  select * into ended from billing.subscriptions x
  where x.org_id = firm and x.status = 'canceled' and private.billing_plan_end(x, grace) > now()
  order by x.ended_at desc limit 1;

  return result || jsonb_build_object(
    'subscription', case when s.id is not null then jsonb_build_object(
      'id', s.id, 'plan_key', s.plan_key,
      'plan_name', (select p.name from billing.plans p where p.key = s.plan_key),
      'cycle', s.cycle, 'method', s.method, 'value_cents', s.value_cents, 'status', s.status,
      'first_due', s.first_due, 'paid_through', s.paid_through, 'plan_end', private.billing_plan_end(s, grace),
      'cancel_at', s.cancel_at, 'suspended', s.suspended_at is not null, 'checkout_expires_at', s.checkout_expires_at, 'created_at', s.created_at,
      'provider', s.provider, 'provider_subscription_id', s.provider_subscription_id,
      -- A coupon it took (D6): the plan's price without it, and the discounted charges still to come (null: every
      -- one; 0: none, the plan's price from the next charge on); nothing once the discount ended.
      'coupon', case when s.coupon_code is not null and s.coupon_ended_at is null then jsonb_build_object(
        'code', s.coupon_code, 'list_cents', s.list_cents,
        'charges_left', case when s.coupon_charges is not null then greatest(s.coupon_charges - (
          select count(*) from billing.invoices i where i.subscription_id = s.id and i.status = 'paid'), 0)::int end)
      end) end,
    'ended', case when ended.id is not null then jsonb_build_object(
      'id', ended.id, 'plan_key', ended.plan_key, 'ends_at', private.billing_plan_end(ended, grace)) end,
    'open_charge', (
      select jsonb_build_object('id', i.id, 'provider_charge_id', i.provider_charge_id, 'value_cents', i.value_cents,
                                'due_date', i.due_date, 'status', i.status, 'method', i.method,
                                'invoice_url', i.invoice_url)
      from billing.invoices i
      where i.subscription_id = s.id and i.status in ('overdue', 'pending')
      order by (i.status = 'overdue') desc, i.due_date, i.id
      limit 1),
    -- An unpaid charge of a subscription that ended (a checkout given up or expired, a subscription cancelled) was
    -- cancelled at the provider with it: the list says so, never that the firm still owes it. The mirror keeps what
    -- the provider said, so a payment that still arrives is applied as before.
    'invoices', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'value_cents', i.value_cents, 'due_date', i.due_date,
                                          'status', case when i.status in ('pending', 'overdue') and o.status in
                                                               ('abandoned', 'canceled') then 'canceled'
                                                         else i.status end,
                                          'method', i.method, 'paid_on', i.paid_on, 'invoice_url', i.invoice_url)
                       order by i.due_date desc, i.id)
      from (select * from billing.invoices x where x.org_id = firm order by x.due_date desc, x.id limit 24) i
      join billing.subscriptions o on o.id = i.subscription_id),
      '[]'::jsonb),
    'profile', (
      select jsonb_build_object('name', b.name, 'document', b.document, 'email', b.email,
                                'postal_code', b.postal_code, 'address_number', b.address_number, 'phone', b.phone)
      from billing.billing_profiles b where b.org_id = firm),
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object('key', p.key, 'name', p.name, 'monthly_cents', p.monthly_cents,
                                          'yearly_cents', p.yearly_cents, 'limits', p.limits)
                       order by p.position, p.key)
      from billing.plans p where p.on_sale), '[]'::jsonb));
end
$$;
