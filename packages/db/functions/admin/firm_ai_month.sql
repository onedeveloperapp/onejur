-- The AI of one firm in the month, for its dossier (parity IA-071; D43): the cost and the calls (those with no price
-- apart), the cost by day, and the share of the AI its plan includes when the plan names a quota (D7).
create or replace function admin.firm_ai_month(p_firm uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_month date := date_trunc('month', private.brasilia_today())::date;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from core.firms f where f.id = p_firm) then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'month', v_month,
    'cost', coalesce((select sum(s.cost_usd_micros) from ai.spend_days s
                      where s.org_id = p_firm and s.day >= v_month), 0),
    'calls', coalesce((select sum(s.calls) from ai.spend_days s where s.org_id = p_firm and s.day >= v_month), 0),
    'unpriced', coalesce((select sum(s.unpriced_calls) from ai.spend_days s
                          where s.org_id = p_firm and s.day >= v_month), 0),
    'share', private.ai_quota_share(p_firm),
    'usd_brl', (select s.value from ref.settings s where s.key = 'ai_usd_brl'),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'cost', d.cost, 'calls', d.calls) order by d.day)
      from (select s.day, sum(s.cost_usd_micros) as cost, sum(s.calls) as calls from ai.spend_days s
            where s.org_id = p_firm and s.day >= v_month group by s.day) d
    ), '[]'::jsonb)
  );
end
$$;
