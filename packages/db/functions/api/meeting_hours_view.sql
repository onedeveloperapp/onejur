-- The firm's lawyers and how each meets clients, for the Horários tab of the Atendente page (parity AT-057, AT-032):
-- every sócio and advogado, with their duration, gap, way and weekly hours (none set until they are), and whether the
-- reader changes them (their own, or anybody's for who manages the firm or a sócio).
create or replace function api.meeting_hours_view() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'me', auth.uid(),
    'manages', private.attendant_manager(),
    'lawyers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', m.user_id, 'name', coalesce(p.display_name, ''), 'function', m.firm_function,
               'minutes', coalesce(s.minutes, 30), 'gap', coalesce(s.gap, 0), 'mode', coalesce(s.mode, 'call'),
               'video_link', s.video_link, 'set', s.user_id is not null,
               'hours', coalesce((select jsonb_agg(jsonb_build_object('dia', h.weekday, 'de', to_char(h.starts, 'HH24:MI'),
                                                                     'ate', to_char(h.ends, 'HH24:MI'))
                                                   order by h.weekday, h.starts)
                                  from work.meeting_hours h where h.org_id = m.org_id and h.user_id = m.user_id),
                                 '[]'::jsonb))
               order by m.user_id <> auth.uid(), p.display_name)
      from core.memberships m
      join core.profiles p on p.id = m.user_id
      left join work.meeting_settings s on s.org_id = m.org_id and s.user_id = m.user_id
      where m.org_id = me.org_id and m.firm_function in ('socio', 'advogado')), '[]'::jsonb))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
