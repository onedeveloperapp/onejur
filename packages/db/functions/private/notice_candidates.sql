-- The process notices a case owes its people, from the case's own record (parity AT-058; D55): a refused document asked
-- again at once and, if still refused, again after the days of the setting; every document received, with what comes
-- next; the questions of the client's account still unanswered, once per round; and the facts of the petition to
-- check, once ready and a day later; a hearing marked or changed, the day before it, and what it gave; a POP's step
-- that tells the client, on its day (F11); and the thanks with the referral ask once a client confirmed on their link
-- that their money arrived (F12). One per person, kind and occurrence, and one phone once per family (the first by
-- position); what was already reserved is owed no more. due_at says when each is due; a closed or refused case owes
-- nothing but the thanks, which a case closed meanwhile still owes.
create or replace function private.notice_candidates(p_case uuid)
returns table (kind text, occurrence text, person_id uuid, first_name text, wa_id text, uf text, due_at timestamptz,
               params jsonb)
language sql stable security definer set search_path = ''
as $$
  with c as (
    select x.id, x.org_id, x.stage from cases.cases x where x.id = p_case and x.stage not in ('closed', 'refused')
  ),
  r as (select * from private.notice_recipients(p_case)),
  facts as (
    -- A refused document, at once and again after the days of the setting.
    select k.kind, n.id::text || ':' || floor(extract(epoch from n.state_since))::bigint as occurrence, n.party_id,
           n.state_since + case when k.kind = 'notice.document_again'
             then make_interval(days => coalesce(((select private.knobs()) -> 'notices' ->> 'again_days')::int, 7))
             else interval '0' end as due_at,
           jsonb_build_object('document', n.name, 'document_kind', n.kind, 'reason', n.reason) as params
    from cases.needs n
    join c on c.id = n.case_id
    cross join (values ('notice.document_refused'), ('notice.document_again')) k (kind)
    where n.state = 'refused'
      -- A case stopped until a meeting asks the client nothing (AT-032); the other notices go on.
      and not exists (select 1 from cases.case_pauses x where x.case_id = c.id and x.ended_at is null)
    union all
    -- Every essential document received.
    select 'notice.case_received', '', null::uuid,
           (select max(n.state_since) from cases.needs n where n.case_id = c.id),
           jsonb_build_object('stage', c.stage)
    from c
    where exists (select 1 from cases.needs n where n.case_id = c.id and n.essential)
      and not exists (select 1 from cases.needs n where n.case_id = c.id and n.essential
                      and n.state not in ('accepted', 'not_have'))
    union all
    -- The questions of the account's latest round still unanswered.
    select 'notice.case_questions', 'round:' || q.round, null::uuid, q.asked_at, jsonb_build_object('count', q.open)
    from c
    cross join lateral (
      select a.round, max(a.created_at) as asked_at, count(*) filter (where a.answer is null) as open
      from cases.answers a where a.case_id = c.id
      group by a.round order by a.round desc limit 1
    ) q
    where q.open > 0
      and not exists (select 1 from cases.case_pauses x where x.case_id = c.id and x.ended_at is null)
    union all
    -- The facts of the petition for the client to check (IA-044): told once they are ready, and again a day later
    -- while the client has not answered.
    select k.kind, 'v' || f.version, null::uuid,
           f.ready_at + case when k.kind = 'notice.piece_facts_again' then interval '24 hours' else interval '0' end,
           '{}'::jsonb
    from c
    join lawsuits.piece_facts f on f.case_id = c.id
    cross join (values ('notice.piece_facts'), ('notice.piece_facts_again')) k (kind)
    where f.status = 'ready' and f.ready_at is not null
    union all
    -- A hearing (TB-049, TB-054): told when it is marked or changed and again the day before, while it is still ahead;
    -- what it gave told minutes after a person said it, so a correction arrives first, never the settlement's value.
    select k.kind, h.id::text || ':' || floor(extract(epoch from h.starts_at))::bigint, null::uuid,
           case when k.kind = 'notice.hearing_soon' then h.starts_at - interval '1 day' else h.updated_at end,
           jsonb_build_object('kind', h.kind, 'mode', h.mode,
             'day', to_char(h.starts_at at time zone h.zone, 'DD/MM/YYYY'),
             'time', to_char(h.starts_at at time zone h.zone, 'HH24:MI'), 'place', h.place, 'link', h.link)
    from c
    join lawsuits.hearings h on h.case_id = c.id and h.status = 'scheduled' and h.starts_at > now()
    cross join (values ('notice.hearing'), ('notice.hearing_soon')) k (kind)
    union all
    select 'notice.hearing_outcome', h.id::text, null::uuid, h.reported_at + interval '10 minutes',
           jsonb_build_object('result', h.result,
             'due', case when h.result = 'acordo' then to_char(h.settlement_due_on, 'DD/MM/YYYY') end)
    from c
    join lawsuits.hearings h on h.case_id = c.id and h.status = 'held' and h.reported_at > now() - interval '7 days'
    union all
    -- A lawsuit filed (TB-079): told once, with its number and its court, never for one filed before the case was in
    -- OneJur.
    select 'notice.filed', r.lawsuit_id::text, null::uuid, r.created_at,
           jsonb_build_object('number', substr(r.number, 1, 7) || '-' || substr(r.number, 8, 2) || '.'
                                || substr(r.number, 10, 4) || '.' || substr(r.number, 14, 1) || '.'
                                || substr(r.number, 15, 2) || '.' || substr(r.number, 17, 4), 'court', l.court)
    from c
    join lawsuits.lawsuits l on l.case_id = c.id
    join filing.receipts r on r.lawsuit_id = l.id and not r.before_platform and r.created_at > now() - interval '7 days'
    union all
    -- A POP's step "avisar o cliente" (TR-A04, F11): OneJur's task tells the case's clients the firm's words of the step,
    -- on its day (at once when it has none), once per task; the task closes when it is sent.
    select 'notice.pop_step', t.id::text, null::uuid,
           coalesce(private.brasilia_start(t.due_on) + interval '9 hours', t.created_at),
           jsonb_build_object('text', t.own_message)
    from c
    join work.tasks t on t.case_id = c.id and t.by_one and t.own_work = 'notify_client' and t.done_at is null
    union all
    -- The thanks and the referral ask (MK-034, AT-035, CA-014): once per case, to whoever answers for the first part a
    -- client confirmed on their link, within the 24 hours after; nothing is offered in exchange (the OAB's code of
    -- ethics), which the words say.
    select 'notice.referral_ask', '',
           coalesce(s.party_id, (select a.id from cases.parties a where a.case_id = k.id and a.role = 'author'
                                 order by a.position, a.id limit 1)),
           s.client_confirmed_at, '{}'::jsonb
    from cases.cases k
    cross join lateral (select x.party_id, x.client_confirmed_at from fin.shares x
                        where x.case_id = k.id and x.client_confirmed_at is not null
                        order by x.client_confirmed_at, x.id limit 1) s
    where k.id = p_case and k.stage <> 'refused'
      and s.client_confirmed_at > now() - interval '24 hours'
      and not exists (select 1 from ops.outbound_notices o
                      where o.kind = 'notice.referral_ask' and o.subject_type = 'case' and o.subject_id = p_case::text)
  ),
  owed as (
    select distinct on (f.kind, f.occurrence, coalesce(r.wa_id, r.person_id::text))
           f.kind, f.occurrence, r.person_id, r.first_name, r.wa_id, r.uf, f.due_at, f.params, r.seat
    from facts f
    join r on f.party_id is null or r.for_party = f.party_id
    order by f.kind, f.occurrence, coalesce(r.wa_id, r.person_id::text), r.seat, r.person_id
  )
  select distinct on (o.kind, o.occurrence, o.person_id)
         o.kind, o.occurrence, o.person_id, o.first_name, o.wa_id, o.uf, o.due_at, o.params
  from owed o
  -- The thanks goes to who never said no to the firm's marketing, while OneJur holds their conversation (MK-034).
  where not (o.kind = 'notice.referral_ask'
             and (exists (select 1 from core.people p where p.id = o.person_id and p.marketing_off_at is not null)
                  or exists (select 1 from msg.conversations v join cases.cases k on k.id = p_case and v.org_id = k.org_id
                             where v.wa_id = o.wa_id and v.holder <> 'onejur')))
  -- The questions are asked in the conversation itself while the client may be written to there (AT-043).
    and not (o.kind = 'notice.case_questions' and o.wa_id is not null
             and exists (select 1 from msg.conversations v join cases.cases k on k.id = p_case and v.org_id = k.org_id
                         where v.wa_id = o.wa_id and v.holder <> 'person'
                           and v.last_inbound_at > now() - interval '24 hours'))
    and not exists (select 1 from ops.outbound_notices s
                    where s.kind = o.kind and s.subject_type = 'case' and s.subject_id = p_case::text
                      and s.recipient = o.person_id::text and s.occurrence = o.occurrence)
  order by o.kind, o.occurrence, o.person_id
$$;
