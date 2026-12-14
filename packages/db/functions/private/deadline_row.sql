-- A deadline as a list or a card shows it (parity TB-046): the day kept (or the rule's, before a confirmation), the
-- internal day, how the rule counted and what it could not know, who confirmed, and the case and lawsuit it is of.
create or replace function private.deadline_row(d lawsuits.deadlines) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id, 'title', d.title, 'act', d.act, 'days', d.days, 'counting', d.counting, 'trigger', d.trigger,
    'start_on', d.start_on, 'portal_on', d.portal_on, 'status', d.status, 'origin', d.origin,
    'due_on', d.due_on, 'internal_on', d.internal_on, 'day', coalesce(d.confirmed_on, d.due_on),
    'confirmed_on', d.confirmed_on, 'confirmed_alone', d.confirmed_alone, 'confirm_reason', d.confirm_reason,
    'confirmed_by', (select p.display_name from core.profiles p where p.id = d.confirmed_by),
    'review_reason', d.review_reason, 'count_failure', d.count_failure,
    'rule', d.rule, 'assumptions', coalesce(d.count -> 'assumptions', '[]'::jsonb),
    'skipped', coalesce(d.count -> 'skipped', '[]'::jsonb), 'moved', d.count -> 'moved',
    'published_on', d.count ->> 'publishedOn',
    'case_id', d.case_id, 'case_number', (select c.number from cases.cases c where c.id = d.case_id),
    'lawsuit_id', d.lawsuit_id, 'cnj', (select l.cnj from lawsuits.lawsuits l where l.id = d.lawsuit_id),
    'court', (select l.court from lawsuits.lawsuits l where l.id = d.lawsuit_id),
    'publication_id', d.publication_id, 'done_at', d.done_at, 'done_reason', d.done_reason)
$$;
