-- The share of the AI its plan includes that a firm used in the month (Brasília), in whole percent; null when the plan
-- names no quota (D7: the owner's number, ia_cota_mes_micros in core.firm_entitlements).
create or replace function private.ai_quota_share(p_org uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select floor(coalesce((
           select sum(s.cost_usd_micros) from ai.spend_days s
           where s.org_id = p_org and s.day >= date_trunc('month', private.brasilia_today())::date
         ), 0) * 100.0 / q.quota)::int
  from (
    select nullif(nullif(e.limits ->> 'ia_cota_mes_micros', '')::bigint, 0) as quota
    from core.firm_entitlements e where e.org_id = p_org
  ) q
  where q.quota > 0
$$;
