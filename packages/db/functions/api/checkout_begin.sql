-- The first step of buying a plan (parity ID-049): who manages the firm, at aal2, with the billing profile saved, asks
-- for a plan on sale, its cycle (the plan must have that price) and the way to pay. The subscription is kept here before
-- the provider is called, so a second press, a closed tab or a lost answer finds this same row: a checkout of the same
-- choice is answered again (reused); one not yet at the provider takes the new choice; one already at the provider must
-- be abandoned first (checkout_open). It expires after checkout_hours (billing.expire_checkout). A coupon typed with it
-- (D6) is held while the checkout begins, so its last use is taken once; the price with it is what the provider charges,
-- and the plan's price stays beside it for when the discount ends. Returns what the app sends to the provider; the
-- provider's ids come back through api.checkout_started.
drop function if exists api.checkout_begin(text, text, text, text);
create or replace function api.checkout_begin(p_plan text, p_cycle text, p_method text, p_provider text,
                                              p_coupon text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  plan billing.plans;
  profile billing.billing_profiles;
  live billing.subscriptions;
  v_value integer;
  v_list integer;
  c billing.coupons;
  v_reused boolean := false;
  v_expires timestamptz := now() + make_interval(hours => coalesce((private.knobs() ->> 'checkout_hours')::int, 24));
  v_id uuid;
begin
  if p_cycle is null or p_cycle not in ('monthly', 'yearly') or p_method is null
     or p_method not in ('pix', 'credit_card') or p_provider is null or p_provider not in ('asaas', 'fake') then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into plan from billing.plans p where p.key = p_plan and p.on_sale;
  if plan.key is null then
    raise exception 'plan_not_for_sale' using errcode = '22023';
  end if;
  v_value := case p_cycle when 'monthly' then plan.monthly_cents else plan.yearly_cents end;
  if v_value is null or v_value <= 0 then
    raise exception 'cycle_not_offered' using errcode = '22023';
  end if;
  select * into profile from billing.billing_profiles b where b.org_id = firm;
  if profile.org_id is null then
    raise exception 'profile_missing' using errcode = '22023';
  end if;

  select * into live from billing.subscriptions s
  where s.org_id = firm and s.status in ('checkout', 'active', 'past_due')
  for update;
  if live.status in ('active', 'past_due') then
    raise exception 'already_subscribed' using errcode = '22023';
  end if;

  v_list := v_value;
  if nullif(btrim(coalesce(p_coupon, '')), '') is not null then
    c := private.coupon_usable(p_coupon, true, live.id);
    v_value := private.coupon_covers(c, plan, p_cycle);
    if v_value is null then
      raise exception 'coupon_not_for_plan' using errcode = '22023';
    end if;
  end if;

  if live.id is not null then
    if live.provider_subscription_id is not null then
      if (live.plan_key, live.cycle, live.method, live.provider, live.coupon_code)
         is distinct from (plan.key, p_cycle, p_method, p_provider, c.code) then
        raise exception 'checkout_open' using errcode = '22023';
      end if;
      v_reused := true;
      v_id := live.id;
    else
      update billing.subscriptions s
      set plan_key = plan.key, cycle = p_cycle, method = p_method, value_cents = v_value, provider = p_provider,
          coupon_code = c.code, list_cents = case when c.code is not null then v_list end,
          coupon_charges = case when c.code is not null then c.charges end,
          first_due = private.brasilia_today(), checkout_expires_at = v_expires, started_by = auth.uid(),
          updated_at = now()
      where s.id = live.id;
      v_reused := true;
      v_id := live.id;
      perform private.enqueue('billing.expire_checkout', v_id::text, firm, '{}'::jsonb, v_expires);
    end if;
  else
    insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, provider, first_due,
                                       checkout_expires_at, started_by, coupon_code, list_cents, coupon_charges)
    values (firm, plan.key, p_cycle, p_method, v_value, p_provider, private.brasilia_today(), v_expires, auth.uid(),
            c.code, case when c.code is not null then v_list end, case when c.code is not null then c.charges end)
    returning id into v_id;
    perform private.enqueue('billing.expire_checkout', v_id::text, firm, '{}'::jsonb, v_expires);
    perform private.record_audit('billing.checkout_started', firm, 'subscription', v_id::text,
      jsonb_build_object('plan', plan.key, 'cycle', p_cycle, 'method', p_method, 'value_cents', v_value,
                         'coupon', c.code));
    perform private.usage_event('checkout.iniciado', firm);
  end if;

  select * into live from billing.subscriptions s where s.id = v_id;
  return jsonb_build_object(
    'subscription_id', live.id,
    'reused', v_reused,
    'provider_subscription_id', live.provider_subscription_id,
    'customer_id', case when profile.provider = p_provider then profile.provider_customer_id end,
    'payer', jsonb_build_object('name', profile.name, 'document', profile.document, 'email', profile.email,
                                'postal_code', profile.postal_code, 'address_number', profile.address_number,
                                'phone', profile.phone),
    'plan_key', plan.key,
    'plan_name', plan.name,
    'cycle', live.cycle,
    'method', live.method,
    'value_cents', live.value_cents,
    'list_cents', live.list_cents,
    'coupon_code', live.coupon_code,
    'coupon_charges', live.coupon_charges,
    'first_due', live.first_due);
end
$$;
