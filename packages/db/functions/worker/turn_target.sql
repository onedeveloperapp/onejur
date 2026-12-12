-- What OneJur's turn reads of a conversation (msg.turn; parity AT-019, AT-023, AT-027): the firm (private.turn_firm),
-- the person when the conversation knows them, with their cases (number, area, stage, whether the link was sent), the
-- meetings, the triage under way, the last thirty messages with who wrote each, and the instant of the newest one. Null when the conversation is not
-- OneJur's, its number is off, the person asked to stop, or nothing new came since the last turn.
create or replace function worker.turn_target(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'profile_name', c.profile_name,
    'wa_id', c.wa_id,
    'person', (select jsonb_build_object('id', p.id, 'first_name', split_part(btrim(p.full_name), ' ', 1))
               from core.people p where p.id = c.person_id),
    'cases', coalesce((select jsonb_agg(jsonb_build_object(
                          'numero', k.number, 'area', a.name, 'etapa', k.stage,
                          'link_enviado', exists (select 1 from cases.client_link_state l
                                                  where l.case_id = k.id and l.sent_at is not null and l.ended_at is null))
                          order by k.number)
                       from cases.parties x join cases.cases k on k.id = x.case_id
                       left join core.firm_areas a on a.id = k.area_id
                       where x.person_id = c.person_id and k.stage not in ('closed', 'refused')), '[]'::jsonb),
    -- The conversation's meetings (AT-032): the ask that waits for the client's choice or a person, the next meeting set,
    -- and, for a client with an open case, the lawyer and the free times OneJur would offer.
    'meeting', jsonb_build_object(
      'open', (select private.meeting_json(m.id)
                      || jsonb_build_object('lawyer_mode', st.mode, 'lawyer_link', st.video_link)
               from work.client_meetings m
               left join work.meeting_settings st on st.org_id = m.org_id and st.user_id = m.lawyer_id
               where m.conversation_id = c.id and m.status in ('offered', 'to_person') order by m.created_at desc limit 1),
      'next', (select private.meeting_json(m.id) from work.client_meetings m
               where m.conversation_id = c.id and m.status = 'scheduled' and m.ends_at > now()
               order by m.starts_at limit 1),
      'offer', (select private.meeting_offer(c.org_id, k.id)
                from cases.parties x join cases.cases k on k.id = x.case_id
                where x.person_id = c.person_id and k.stage not in ('closed', 'refused')
                order by k.opened_at desc limit 1),
      'case_id', (select k.id from cases.parties x join cases.cases k on k.id = x.case_id
                  where x.person_id = c.person_id and k.stage not in ('closed', 'refused')
                  order by k.opened_at desc limit 1)),
    -- The triage by an area's script under way in the conversation (AT-029).
    'intake', w.area_intake,
    'messages', coalesce((select jsonb_agg(x.m order by x.at) from (
        select coalesce(m.wa_at, m.created_at) as at,
               jsonb_build_object('de', case m.author when 'client' then 'pessoa' when 'onejur' then 'onejur'
                                                    else 'escritorio' end,
                                  'texto', coalesce(m.body, '[' || m.kind || ']')) as m
        from msg.messages m where m.conversation_id = c.id
        order by coalesce(m.wa_at, m.created_at) desc limit 30) x), '[]'::jsonb),
    'newest', (select max(coalesce(m.wa_at, m.created_at)) from msg.messages m
               where m.conversation_id = c.id and m.direction = 'in'))
    || private.turn_firm(c.org_id)
  from msg.conversations c
  join msg.numbers n on n.id = c.number_id and n.state = 'active'
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.id = p_conversation and c.holder = 'onejur'
    and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
    and exists (select 1 from msg.messages m where m.conversation_id = c.id and m.direction = 'in'
                  and coalesce(m.wa_at, m.created_at) > coalesce(w.seen_until, '-infinity'::timestamptz))
$$;
