-- What OneJur's turn reads of a conversation (msg.turn; parity AT-019, AT-023, AT-027): the firm, the person when the
-- conversation knows them, with their cases (number, area, stage, whether the link was sent), the firm's areas with
-- what each covers (its own, or a module's the firm has), the attendant's name and the areas colleagues take, how much the firm lets OneJur decide alone in the chat, the
-- last thirty messages with who wrote each, and the instant of the newest one. Null when the conversation is not
-- OneJur's, its number is off, the person asked to stop, or nothing new came since the last turn.
create or replace function worker.turn_target(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'firm', (select f.name from core.firms f where f.id = c.org_id),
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
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.name, 'cobre', l.covers,
                                                           'modulo', l.module_key,
                                                           -- The area's published script, for its triage (AT-029).
                                                           'script', (select jsonb_build_object('id', s.id, 'content', s.script)
                                                                      from core.area_scripts s
                                                                      where s.area_id = a.id and s.status = 'published'
                                                                        and l.module_key is null
                                                                      order by s.version desc limit 1))
                                              order by a.created_at)
                       from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
                       where a.org_id = c.org_id and a.removed_at is null
                         and (l.module_key is null or exists (select 1 from core.firm_modules m
                                                              where m.org_id = a.org_id and m.module_key = l.module_key))),
                      '[]'::jsonb),
    -- The attendant's name, and the areas the firm does not serve where it registered colleagues (AT-025, AT-028).
    'attendant', (select st.attendant_name from msg.settings st where st.org_id = c.org_id),
    'referable', coalesce((select jsonb_agg(jsonb_build_object(
                             'law_area', l.key, 'nome', l.name, 'cobre', l.covers,
                             'colegas', (select jsonb_agg(jsonb_build_object(
                                           'id', g.id, 'name', g.name, 'oab_uf', g.oab_uf, 'oab_number', g.oab_number,
                                           'city', g.city, 'phone', g.phone, 'email', g.email)
                                           order by g.position, g.created_at)
                                         from msg.colleague_areas x join msg.colleagues g on g.id = x.colleague_id
                                         where x.law_area = l.key and x.org_id = c.org_id and g.removed_at is null))
                             order by l.position)
                           from ref.law_areas l
                           where l.retired_at is null and l.module_key is null
                             and exists (select 1 from msg.colleague_areas x join msg.colleagues g on g.id = x.colleague_id
                                         where x.law_area = l.key and x.org_id = c.org_id and g.removed_at is null)
                             and not exists (select 1 from core.firm_areas a where a.org_id = c.org_id
                                             and a.removed_at is null and a.law_area = l.key)), '[]'::jsonb),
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
    -- The triage by an area's script under way in the conversation, and how the firm treats its clients (AT-029).
    'intake', w.area_intake,
    'treatment', coalesce((select fp.profile ->> 'tratamento' from core.firm_personalities fp
                           where fp.org_id = c.org_id and fp.status = 'approved'), 'voce'),
    -- The firm's own words of the messages OneJur writes (AT-026): the text in force of each key that has one.
    'words', coalesce((select jsonb_object_agg(x.key, x.body) from (
        select distinct on (f.key) f.key, f.body from msg.firm_messages f
        where f.org_id = c.org_id order by f.key, f.version desc) x where x.body is not null), '{}'::jsonb),
    'open_case_mode', (select m.mode from private.autonomy_mode(c.org_id, 'open_case_from_chat') m),
    'messages', coalesce((select jsonb_agg(x.m order by x.at) from (
        select coalesce(m.wa_at, m.created_at) as at,
               jsonb_build_object('de', case m.author when 'client' then 'pessoa' when 'onejur' then 'onejur'
                                                    else 'escritorio' end,
                                  'texto', coalesce(m.body, '[' || m.kind || ']')) as m
        from msg.messages m where m.conversation_id = c.id
        order by coalesce(m.wa_at, m.created_at) desc limit 30) x), '[]'::jsonb),
    'newest', (select max(coalesce(m.wa_at, m.created_at)) from msg.messages m
               where m.conversation_id = c.id and m.direction = 'in'))
  from msg.conversations c
  join msg.numbers n on n.id = c.number_id and n.state = 'active'
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.id = p_conversation and c.holder = 'onejur'
    and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
    and exists (select 1 from msg.messages m where m.conversation_id = c.id and m.direction = 'in'
                  and coalesce(m.wa_at, m.created_at) > coalesce(w.seen_until, '-infinity'::timestamptz))
$$;
