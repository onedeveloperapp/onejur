-- What the Agenda of a firm holds over some days (parity TR-040, TR-044, TR-045; the old agenda_items of 0132 to 0383),
-- in one statement: the deadlines still to keep on their fatal day (a month past the range too, since the internal day
-- the screen draws falls before it), with what the rule counted so the internal day can be told; the hearings, a
-- cancelled one too, in their own zone; the sessions of judgment with the limit to register for oral argument while
-- the firm has not said whether it argues; each with who answers for it. With p_screen, also what only the screen
-- draws: the publications on the day the DJEN made them available (what was triaged, never OneJur's reading nor the
-- text), the meetings with a lawyer set or held, each with the Funil's areas it is of, and the courts' closed and
-- suspended days with where the firm's lawsuits still open run, so the screen keeps a day only when it touches one of
-- them; the people's tasks with a day (F11), never OneJur's own work; and the Conteúdo's pieces with a day (F12,
-- parity MK-048), while the firm has it on: of the firm's own areas only, since the Agenda has no module chosen (a
-- module's area is read on the Conteúdo's board once chosen), on the day planned, or the day a published one went out.
create or replace function private.agenda_items(p_org uuid, p_from date, p_to date, p_screen boolean)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'deadlines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'act', d.act, 'act_name', a.name, 'title', d.title, 'status', d.status,
        'day', x.day, 'due_on', d.due_on, 'internal_on', d.internal_on,
        'starts_on', d.count ->> 'startsOn', 'skipped', coalesce(d.count -> 'skipped', '[]'::jsonb),
        'internal_days', coalesce(
          (select i.days from lawsuits.internal_days i where i.org_id = d.org_id and i.act = d.act),
          (select i.days from lawsuits.internal_days i where i.org_id = d.org_id and i.act = '*'), 2),
        'case_id', d.case_id, 'case_number', c.number, 'is_test', c.is_test, 'cnj', l.cnj, 'court', l.court,
        'lawsuit_id', d.lawsuit_id, 'changed_at', d.updated_at,
        'people', private.agenda_people(p_org, d.lawsuit_id, c.responsible_id, null)
      ) order by x.day, d.id)
      from lawsuits.deadlines d
      cross join lateral (select coalesce(d.confirmed_on, least(d.due_on, d.previous_due_on)) as day) x
      join cases.cases c on c.id = d.case_id
      join lawsuits.lawsuits l on l.id = d.lawsuit_id
      left join ref.deadline_acts a on a.slug = d.act
      where d.org_id = p_org and d.status in ('to_confirm', 'open', 'review')
        and x.day between p_from and p_to + 31
    ), '[]'::jsonb),
    'hearings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'kind', h.kind, 'mode', h.mode, 'status', h.status, 'starts_at', h.starts_at, 'zone', h.zone,
        'place', h.place, 'result', h.result,
        'attendee', coalesce((select p.display_name from core.profiles p where p.id = h.attendee_user),
                             (select k.name from lawsuits.hearing_contacts k where k.id = h.attendee_contact)),
        'case_id', h.case_id, 'case_number', c.number, 'is_test', c.is_test, 'cnj', l.cnj, 'court', l.court,
        'lawsuit_id', h.lawsuit_id, 'changed_at', h.updated_at,
        'people', private.agenda_people(p_org, h.lawsuit_id, c.responsible_id, h.attendee_user)
      ) order by h.starts_at, h.id)
      from lawsuits.hearings h
      join cases.cases c on c.id = h.case_id
      join lawsuits.lawsuits l on l.id = h.lawsuit_id
      where h.org_id = p_org
        and h.starts_at >= (p_from::timestamp at time zone 'America/Sao_Paulo') - interval '1 day'
        and h.starts_at < ((p_to + 1)::timestamp at time zone 'America/Sao_Paulo') + interval '1 day'
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'kind', s.session_kind, 'starts_on', s.session_on, 'starts_at', s.session_hour,
        'limit_on', s.limit_on, 'limit_hour', s.limit_hour, 'oral', s.oral,
        'case_id', s.case_id, 'case_number', c.number, 'is_test', c.is_test, 'cnj', l.cnj, 'court', l.court,
        'lawsuit_id', s.lawsuit_id, 'changed_at', s.updated_at,
        'people', private.agenda_people(p_org, s.lawsuit_id, c.responsible_id, null)
      ) order by s.session_on, s.id)
      from lawsuits.judgment_sessions s
      join cases.cases c on c.id = s.case_id
      join lawsuits.lawsuits l on l.id = s.lawsuit_id
      where s.org_id = p_org and s.status = 'scheduled'
        and (s.session_on between p_from and p_to
             or (s.oral = 'pending' and s.limit_on between p_from and p_to))
    ), '[]'::jsonb),
    'publications', case when p_screen then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'available_on', p.available_on, 'court', p.court, 'cnj', p.cnj, 'kind', p.kind,
        'document_type', p.document_type, 'category', p.category, 'ack_owed', p.ack_owed,
        'case_id', p.case_id, 'case_number', c.number, 'is_test', coalesce(c.is_test, false)
      ) order by p.available_on, p.id)
      from lawsuits.publications p
      left join cases.cases c on c.id = p.case_id
      where p.org_id = p_org and p.active and p.origin <> 'history' and p.available_on between p_from and p_to
    ), '[]'::jsonb) else '[]'::jsonb end,
    'meetings', case when p_screen then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'status', m.status, 'outcome', m.outcome, 'starts_at', m.starts_at, 'ends_at', m.ends_at,
        'mode', m.mode, 'contact', coalesce(pe.full_name, v.profile_name, ''),
        'conversation_id', m.conversation_id, 'case_id', m.case_id, 'case_number', c.number,
        'is_test', coalesce(c.is_test, false), 'changed_at', m.updated_at,
        -- The Funil's areas the meeting is of, for the cut its "Reuniões do mês" opens (D37, MK-081).
        'areas', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by lower(x.name), x.id)
                           from core.firm_areas x
                           where x.org_id = p_org and private.funnel_meeting_area(p_org, m.conversation_id, x.id)),
                          '[]'::jsonb),
        'people', case when exists (select 1 from core.memberships ms where ms.org_id = p_org and ms.user_id = m.lawyer_id)
                       then array[m.lawyer_id] else '{}'::uuid[] end
      ) order by m.starts_at, m.id)
      from work.client_meetings m
      join msg.conversations v on v.id = m.conversation_id
      left join core.people pe on pe.id = v.person_id
      left join cases.cases c on c.id = m.case_id
      where m.org_id = p_org and m.status in ('scheduled', 'done')
        and m.starts_at >= (p_from::timestamp at time zone 'America/Sao_Paulo') - interval '1 day'
        and m.starts_at < ((p_to + 1)::timestamp at time zone 'America/Sao_Paulo') + interval '1 day'
    ), '[]'::jsonb) else '[]'::jsonb end,
    -- The tasks with a day (TR-040, F11): the people's, open and done, never OneJur's own work.
    'tasks', case when p_screen then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'day', t.due_on, 'done', t.done_at is not null, 'origin', t.origin,
        'case_id', t.case_id, 'case_number', c.number, 'is_test', coalesce(c.is_test, false), 'changed_at', t.updated_at,
        'people', case when exists (select 1 from core.memberships ms where ms.org_id = p_org and ms.user_id = t.owner_id)
                       then array[t.owner_id] else '{}'::uuid[] end
      ) order by t.due_on, t.position, t.id)
      from work.tasks t
      left join cases.cases c on c.id = t.case_id
      where t.org_id = p_org and not t.by_one and t.due_on between p_from and p_to
    ), '[]'::jsonb) else '[]'::jsonb end,
    'content', case when p_screen then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'title', p.title, 'day', x.day, 'status', p.status, 'network', p.network, 'format', p.format,
        'area_name', a.name, 'changed_at', p.updated_at
      ) order by x.day, p.id)
      from mkt.content_pieces p
      join mkt.settings s on s.org_id = p.org_id and s.content_since is not null
      left join core.firm_areas a on a.id = p.area_id
      left join ref.law_areas l on l.key = a.law_area
      cross join lateral (
        select case when p.status = 'publicado' and p.published_at is not null
                    then (p.published_at at time zone 'America/Sao_Paulo')::date else p.planned_on end as day) x
      where p.org_id = p_org and p.status in ('em_fila', 'produzindo', 'em_validacao', 'aguardando', 'publicado')
        and l.module_key is null and x.day between p_from and p_to
    ), '[]'::jsonb) else '[]'::jsonb end,
    'court_days', case when p_screen then coalesce((
      select jsonb_agg(jsonb_build_object(
        'court', d.court, 'day', d.day, 'kind', d.kind, 'label', d.label,
        'proceeding_kinds', d.proceeding_kinds, 'systems', d.systems, 'comarcas', d.comarcas
      ) order by d.day, d.court, d.label)
      from ref.calendar_days d
      where d.day between p_from and p_to and d.kind in ('closed', 'suspended')
        and d.court in (select l.court from lawsuits.lawsuits l where l.org_id = p_org and l.status = 'filed')
    ), '[]'::jsonb) else '[]'::jsonb end,
    'court_places', case when p_screen then coalesce((
      select jsonb_agg(place order by place ->> 'court', place ->> 'kind', place ->> 'system', place ->> 'comarca')
      from (
        select distinct jsonb_build_object('court', l.court, 'kind', l.kind, 'system', l.system, 'comarca', l.comarca)
          as place
        from lawsuits.lawsuits l where l.org_id = p_org and l.status = 'filed'
      ) places
    ), '[]'::jsonb) else '[]'::jsonb end
  )
$$;
