-- The top of a case, in one read (docs/PLANO.md F3: "o topo numa transação"; parity CA-016, CA-021), for a person of the
-- firm at aal2: its number, area, origin, stage and since when, who answers for it, the firm's note, the people it is
-- for, the state the rule stored, with whether it is being computed again (no state yet, or a fact moved after it), and
-- its lawsuits, and whether the firm's WhatsApp is connected; and since when the worker was asked the state it computes
-- now, so the top says since when it updates and when that took longer than it should (caso-10 of the review).
-- Null for a case that is not of the reader's firm.
drop function if exists api.case_top(uuid);
create or replace function api.case_top(p_case uuid)
returns table (
  id uuid,
  number int,
  area text,
  module_key text,
  case_type text,
  origin text,
  stage text,
  stage_since timestamptz,
  responsible_id uuid,
  responsible text,
  note text,
  is_test boolean,
  opened_at timestamptz,
  opened_by text,
  people jsonb,
  state jsonb,
  updating boolean,
  link jsonb,
  firm text,
  lawsuits jsonb,
  whatsapp_on boolean,
  updating_since timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.number, a.name, c.module_key, c.case_type, c.origin, c.stage, c.stage_since, c.responsible_id,
    r.display_name, c.note, c.is_test, c.opened_at, o.display_name,
    coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'party', x.id, 'name', p.full_name, 'role', x.role,
                                                  'cpf', p.cpf, 'birth_date', p.birth_date)
                               order by x.role, x.position, x.added_at)
              from cases.parties x join core.people p on p.id = x.person_id where x.case_id = c.id), '[]'::jsonb),
    (select jsonb_build_object('holder', s.holder, 'why', s.why, 'step', s.step, 'step_since', s.step_since,
                               'stagnant_after', s.stagnant_after, 'flags', s.flags, 'lines', s.lines,
                               'tab_marks', s.tab_marks, 'computed_at', s.computed_at)
     from cases.case_state s where s.case_id = c.id),
    coalesce((select s.computed_rev < private.case_rev(c.id) from cases.case_state s where s.case_id = c.id), true),
    -- The newest link of the case, for its card: never the token, which is shown only when it is made.
    (select jsonb_build_object('id', l.id, 'live', l.ended_at is null and l.expires_at > now(),
                               'made_at', l.made_at, 'expires_at', l.expires_at, 'sent_at', l.sent_at,
                               'sent_how', l.sent_how, 'opened_at', l.opened_at, 'ended_at', l.ended_at,
                               'end_reason', l.end_reason, 'opens', coalesce(v.opens, 0), 'last_at', v.last_at,
                               'phone', p.phone)
     from cases.client_link_state l
     left join cases.link_visits v on v.link_id = l.id
     join cases.parties x on x.id = l.party_id
     join core.people p on p.id = x.person_id
     where l.case_id = c.id
     order by (l.ended_at is null) desc, l.made_at desc limit 1),
    (select f.name from core.firms f where f.id = c.org_id),
    -- The lawsuits of the case, as the court writes them (parity CA-096: the number as the court writes it).
    coalesce((select jsonb_agg(jsonb_build_object('cnj', l.cnj, 'court', l.court, 'kind', l.kind, 'unit', l.unit,
                                                  'comarca', l.comarca, 'class_name', l.class_name,
                                                  'filed_on', l.filed_on, 'origin', l.origin)
                               order by l.created_at)
              from lawsuits.lawsuits l where l.case_id = c.id), '[]'::jsonb),
    -- Whether the firm's WhatsApp is connected: OneJur then sends the client's link itself (AT-047).
    exists (select 1 from msg.numbers n where n.org_id = c.org_id and n.state = 'active'),
    (select min(j.created_at) from ops.jobs j
     where j.kind = 'cases.state' and j.key = c.id::text and j.state in ('queued', 'running'))
  from core.memberships m
  join cases.cases c on c.org_id = m.org_id and c.id = p_case
  left join core.firm_areas a on a.id = c.area_id
  left join core.profiles r on r.id = c.responsible_id
  left join core.profiles o on o.id = c.opened_by
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
$$;
