-- OneJur's own WhatsApp as the operator's console reads it (the user, 2026-12-15): the number in use or the last one,
-- whether it answers, the linking by QR open or ended in the last ten minutes with its QR, and what went to the teams'
-- WhatsApp in the last seven days, by how it ended.
create or replace function admin.platform_whatsapp() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'number', (select jsonb_build_object('id', p.id, 'display_phone', p.display_phone, 'state', p.state,
                                         'web_state', p.web_state, 'web_offline_since', p.web_offline_since,
                                         'web_checked_at', p.web_checked_at, 'connected_at', p.connected_at,
                                         'disconnected_at', p.disconnected_at, 'disconnect_reason', p.disconnect_reason)
               from msg.platform_numbers p order by (p.state = 'active') desc, p.connected_at desc limit 1),
    'link', (select jsonb_build_object('id', l.id, 'state', l.state, 'again', l.number_id is not null and l.state <> 'linked',
                                       'qr', l.qr, 'qr_at', l.qr_at, 'failure', l.failure, 'created_at', l.created_at,
                                       'ended_at', l.ended_at)
             from msg.web_links l
             where l.org_id is null and (l.ended_at is null or l.ended_at > now() - interval '10 minutes')
             order by l.created_at desc limit 1),
    'sends', (select coalesce(jsonb_object_agg(s.state, s.n), '{}'::jsonb)
              from (select o.state, count(*) as n from ops.outbound_notices o
                    where o.kind = 'msg.team_whatsapp' and o.reserved_at > now() - interval '7 days'
                    group by o.state) s),
    'keys', coalesce((select private.knobs()) -> 'team_whatsapp_keys', '[]'::jsonb)
  );
end
$$;
