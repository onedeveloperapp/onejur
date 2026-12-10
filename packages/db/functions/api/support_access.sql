-- The support's access as everyone of the firm reads it (parity OP-018): whether the support may come in now, until
-- when, who let it and with what note, whether whoever reads may change it, and the last ten visits with their reason,
-- the person visited and when they began and ended, never the operator's name (D43); and the support's open request
-- with its reason (OP-019).
create or replace function api.support_access() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  duty core.firm_function := private.firm_function();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'live', (
      select jsonb_build_object('until', a.ends_at, 'granted_at', a.granted_at, 'note', a.note,
        'granted_by', p.display_name)
      from core.support_authorizations a
      left join core.profiles p on p.id = a.granted_by
      where a.org_id = firm and a.ended_at is null and a.ends_at > now()
    ),
    -- The support's open request (OP-019), with its reason, never the operator's name.
    'request', (
      select jsonb_build_object('requested_at', r.requested_at, 'reason', r.reason)
      from ops.support_requests r
      where r.org_id = firm and r.closed_at is null
    ),
    'manages', coalesce(mine in ('owner', 'admin') or duty = 'socio', false),
    'max_hours', coalesce(((select private.knobs()) ->> 'support_access_max_hours')::integer, 168),
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'person', x.person, 'reason', x.reason, 'started_at', x.started_at, 'ended_at', x.ended_at,
        'live', x.live
      ) order by x.started_at desc)
      from (
        select v.id, p.display_name as person, v.reason, v.started_at,
               case when v.ended_at is not null then v.ended_at when v.ends_at <= now() then v.ends_at end as ended_at,
               v.ended_at is null and v.ends_at > now() as live
        from ops.support_visits v
        left join core.profiles p on p.id = v.user_id
        where v.org_id = firm
        order by v.started_at desc
        limit 10
      ) x
    ), '[]'::jsonb)
  );
end
$$;
