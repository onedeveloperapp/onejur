-- How a firm's OneJur runs (parity OP-009), a part of the dossier of its own: only counts and states, never what the
-- firm keeps (D43). What stopped (jobs that died, by kind) and the sends that failed in seven days; its accounts at
-- vendors by state; what it uses of what its plan allows (areas, the AI of the month; its seats are in the account). Each
-- phase adds its counts here.
create or replace function admin.firm_operation(p_firm uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'dead', (select count(*) from ops.jobs j where j.org_id = p_firm and j.state = 'dead'),
    'notices_failed', (
      select count(*) from ops.outbound_notices n
      where n.org_id = p_firm and n.state = 'failed' and n.reserved_at > now() - interval '7 days'),
    'connections', coalesce((
      select jsonb_object_agg(x.status, x.n)
      from (select c.status, count(*) as n from core.connections c
            where c.org_id = p_firm and c.status <> 'disconnected' group by c.status) x
    ), '{}'::jsonb),
    'areas', (select count(*) from core.firm_areas a where a.org_id = p_firm and a.removed_at is null),
    'areas_max', private.areas_max(p_firm),
    'ai_share', private.ai_quota_share(p_firm));
end
$$;
