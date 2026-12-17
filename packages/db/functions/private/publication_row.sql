-- A publication as a list or a card shows it (parity TB-031, TB-032): the court's words as the gazette wrote them,
-- marks and entities included, whole up to 24,000 characters and else a long start and end (never anything the AI
-- kept that a person does not see), for the server to read them as words (courtExcerpt of @onejur/rules/publicacao)
-- and show their start and end: a cut of the raw text fell in the marks of a page of TJMG and showed only them; what
-- OneJur read of it, and who owes what. The case's number when it has one.
create or replace function private.publication_row(p lawsuits.publications) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'court', p.court, 'cnj', p.cnj, 'available_on', p.available_on, 'kind', p.kind,
    'document_type', p.document_type, 'unit', p.unit, 'origin', p.origin, 'active', p.active,
    'cancel_reason', p.cancel_reason,
    'head', case when char_length(p.body) <= 24000 then p.body else left(p.body, 20000) end,
    'tail', case when char_length(p.body) > 24000 then right(p.body, 4000) end,
    'length', char_length(p.body),
    'category', p.category, 'triaged_by', p.triaged_by, 'urgent', p.urgent, 'read_status', p.read_status,
    'judgment_asked', p.judgment_asked_at is not null and p.judgment is null, 'judgment', p.judgment,
    'ack_owed', p.ack_owed, 'ack_mine', p.ack_owed and p.ack_user = auth.uid(), 'acked_at', p.acked_at, 'acked_mine', p.acked_by = auth.uid(),
    'case_id', p.case_id, 'case_number', (select c.number from cases.cases c where c.id = p.case_id),
    'lawsuit_id', p.lawsuit_id,
    'summary', coalesce(r.action ->> 'resumo_escritorio', r.triage ->> 'resumo'),
    'suggested', case when p.category is null then r.triage ->> 'categoria' end,
    'action', r.action ->> 'acao', 'action_reason', r.action ->> 'motivo',
    'deadline_read', case when r.deadline is not null then jsonb_build_object(
      'accepted', r.deadline -> 'accepted', 'code', r.deadline ->> 'code') end,
    'deadline_settled', p.deadline_settled_at is not null,
    'has_hearing', exists (select 1 from lawsuits.hearings h where h.publication_id = p.id),
    -- What OneJur read of the hearing it sets, for the form on the publication to start from (TR-043).
    'hearing_read', case when r.hearing is not null then jsonb_build_object(
      'accepted', r.hearing -> 'accepted', 'code', r.hearing ->> 'code') end,
    'deadlines', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'status', d.status,
                                                               'day', coalesce(d.confirmed_on, d.due_on)))
                           from lawsuits.deadlines d where d.publication_id = p.id and d.status <> 'cancelled'), '[]'))
  from (select 1) one
  left join lawsuits.publication_readings r on r.publication_id = p.id
$$;
