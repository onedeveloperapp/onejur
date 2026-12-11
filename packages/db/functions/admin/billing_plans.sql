-- The plans as the operator writes them (parity ID-047, ID-056): every plan, on sale or not, with its prices in reais
-- by cycle, its limits and position, how many firms have it now and how many live subscriptions it has.
create or replace function admin.billing_plans()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', p.key, 'name', p.name, 'monthly_cents', p.monthly_cents, 'yearly_cents', p.yearly_cents,
      'on_sale', p.on_sale, 'limits', p.limits, 'position', p.position,
      'firms', (select count(*) from core.firm_entitlements e where e.plan_key = p.key),
      'subscriptions', (select count(*) from billing.subscriptions s
                        where s.plan_key = p.key and s.status in ('active', 'past_due')),
      'floor', p.key = coalesce(private.knobs() ->> 'floor_plan', 'cortesia')
    ) order by p.position, p.key)
    from billing.plans p), '[]'::jsonb);
end
$$;
