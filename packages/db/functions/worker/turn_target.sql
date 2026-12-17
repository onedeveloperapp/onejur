-- What OneJur's turn reads of a conversation (msg.turn; parity AT-019, AT-023, AT-027): the firm (private.turn_firm),
-- the person when the conversation knows them, with their cases (number, area, stage, whether the link was sent), the
-- meetings, the triage under way, the firm's open vacancies and the candidacy the conversation already made (TR-072), the
-- last thirty messages with who wrote each (an audio by its transcript), the instant of the newest one and whether an
-- audio of a moment ago is still being heard; and whether the firm is ready to serve someone new (AT-027, the owner,
-- 2026-11-20: it said how it works and approved its profile) and OneJur already answered here, since who OneJur was
-- serving goes on being served. Null when the conversation is not
-- OneJur's, its number is off, the person asked to stop, or nothing new came since the last turn.
create or replace function worker.turn_target(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'firm_ready', exists (select 1 from core.firm_operation o where o.org_id = c.org_id and o.answered_at is not null)
      and exists (select 1 from core.firm_personalities p where p.org_id = c.org_id and p.status = 'approved'),
    'onejur_spoke', exists (select 1 from msg.messages m
                            where m.conversation_id = c.id and m.direction = 'out' and m.author = 'onejur'),
    'profile_name', c.profile_name,
    'wa_id', c.wa_id,
    'person', (select jsonb_build_object('id', p.id, 'first_name', split_part(btrim(p.full_name), ' ', 1))
               from core.people p where p.id = c.person_id),
    -- The person's cases; for the number the client registered, what their link shows of each (AT-031), so the turn
    -- tells how a case is only to its client and only what the link tells.
    'cases', coalesce((select jsonb_agg(jsonb_build_object(
                          'numero', k.number, 'area', a.name, 'etapa', k.stage,
                          'link_enviado', exists (select 1 from cases.client_link_state l
                                                  where l.case_id = k.id and l.sent_at is not null and l.ended_at is null),
                          'cadastrado', r.registered,
                          'link', case when r.registered then private.link_facts(k.id, y.party_id) end)
                          order by k.number)
                       from (select distinct on (x.case_id) x.case_id, x.id as party_id from cases.parties x
                             where x.person_id = c.person_id order by x.case_id, x.position, x.added_at) y
                       join cases.cases k on k.id = y.case_id
                       left join core.firm_areas a on a.id = k.area_id
                       cross join lateral (select exists (select 1 from core.people p where p.id = c.person_id
                                                          and private.wa_of(p.phone) = c.wa_id) as registered) r
                       where k.stage not in ('closed', 'refused')), '[]'::jsonb),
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
    -- The firm's open vacancies, and the candidacy this conversation (or its number) already made on one (TR-072).
    'vacancies', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'titulo', v.title))
                           from private.vacancies_open(c.org_id) v), '[]'::jsonb),
    'candidate', (select jsonb_build_object('id', k.id, 'vaga', v.title)
                  from work.candidates k join work.vacancies v on v.id = k.vacancy_id and v.status = 'open'
                  where k.org_id = c.org_id and (k.conversation_id = c.id or k.phone = c.wa_id)
                  order by k.created_at desc limit 1),
    -- In the order OneJur received or wrote them (the vendor's time comes in whole seconds).
    'messages', coalesce((select jsonb_agg(x.m order by x.at, x.id) from (
        select m.created_at as at, m.id,
               jsonb_build_object('de', case m.author when 'client' then 'pessoa' when 'onejur' then 'onejur'
                                                    else 'escritorio' end,
                                  'texto', coalesce(m.body,
                                                    case when m.kind = 'audio' and m.transcript_state = 'ready'
                                                           then '(áudio) ' || m.transcript
                                                         when m.kind = 'audio' and m.transcript_state = 'failed'
                                                           then '[áudio que não foi possível ouvir]' end,
                                                    '[' || m.kind || ']')) as m
        from msg.messages m where m.conversation_id = c.id
        order by m.created_at desc, m.id desc limit 30) x), '[]'::jsonb),
    'newest', (select max(coalesce(m.wa_at, m.created_at)) from msg.messages m
               where m.conversation_id = c.id and m.direction = 'in'),
    -- An audio the person sent a moment ago still being fetched or heard: the turn waits for it a short while.
    'waiting_audio', exists (select 1 from msg.messages m
                             where m.conversation_id = c.id and m.direction = 'in' and m.kind = 'audio'
                               and m.created_at > now() - interval '3 minutes'
                               and (m.transcript_state = 'waiting'
                                    or (m.transcript_state is null and m.media_state = 'fetching'))))
    || private.turn_firm(c.org_id)
  from msg.conversations c
  join msg.numbers n on n.id = c.number_id and n.state = 'active'
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.id = p_conversation and c.holder = 'onejur'
    and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
    and exists (select 1 from msg.messages m where m.conversation_id = c.id and m.direction = 'in'
                  and coalesce(m.wa_at, m.created_at) > coalesce(w.seen_until, '-infinity'::timestamptz))
$$;
