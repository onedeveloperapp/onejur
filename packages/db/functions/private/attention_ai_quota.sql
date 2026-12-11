-- The firms that used 80% or more of the AI their plan includes in the month (parity IA-072, IA-A01; D7), for the
-- hourly check: what should be open is every firm over the mark this month, and every line already open. A line opens
-- in the step that sums a run's cost (private.ai_quota_check) and leaves by the hourly close (worker.ai_quota_lines),
-- once the month turns or the share falls under the mark (a quota raised): both commands, so the check only opens what
-- a command missed and never closes a line the close is about to take.
create or replace function private.attention_ai_quota() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  with month as (select date_trunc('month', private.brasilia_today())::date as start)
  select e.org_id, 'month', to_char(m.start, 'YYYY-MM'), null::uuid, null::uuid, null::timestamptz,
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from core.firm_entitlements e
  cross join month m
  cross join lateral (select nullif(nullif(e.limits ->> 'ia_cota_mes_micros', '')::bigint, 0) as quota) q
  cross join lateral (
    select coalesce(sum(s.cost_usd_micros), 0) as spent from ai.spend_days s
    where s.org_id = e.org_id and s.day >= m.start
  ) s
  where q.quota > 0 and s.spent * 100 >= q.quota * 80
  union
  select a.org_id, a.subject_type, a.subject_id, null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from ops.attention a
  where a.kind = 'ai.quota_high'
$$;
