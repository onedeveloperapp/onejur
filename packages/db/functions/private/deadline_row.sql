-- A deadline as a list or a card shows it (parity TB-046): the day kept (or the rule's, before a confirmation), the
-- internal day, how the rule counted and what it could not know, who confirmed, and the case and lawsuit it is of. One
-- brought from the previous system (TB-044) also says that system's day, which it never waits past before a
-- confirmation, the spreadsheet it came in, and, while open, the deadline of its lawsuit it may repeat (or that may
-- repeat it).
create or replace function private.deadline_row(d lawsuits.deadlines) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', d.id, 'title', d.title, 'act', d.act, 'days', d.days, 'counting', d.counting, 'trigger', d.trigger,
    'start_on', d.start_on, 'portal_on', d.portal_on, 'status', d.status, 'origin', d.origin,
    'due_on', d.due_on, 'internal_on', d.internal_on, 'day', coalesce(d.confirmed_on, least(d.due_on, d.previous_due_on)),
    'confirmed_on', d.confirmed_on, 'confirmed_alone', d.confirmed_alone, 'confirm_reason', d.confirm_reason,
    'confirmed_by', (select p.display_name from core.profiles p where p.id = d.confirmed_by),
    'review_reason', d.review_reason, 'count_failure', d.count_failure,
    'rule', d.rule, 'assumptions', coalesce(d.count -> 'assumptions', '[]'::jsonb),
    'skipped', coalesce(d.count -> 'skipped', '[]'::jsonb), 'moved', d.count -> 'moved',
    'published_on', d.count ->> 'publishedOn',
    'case_id', d.case_id, 'case_number', (select c.number from cases.cases c where c.id = d.case_id),
    'lawsuit_id', d.lawsuit_id, 'cnj', (select l.cnj from lawsuits.lawsuits l where l.id = d.lawsuit_id),
    'court', (select l.court from lawsuits.lawsuits l where l.id = d.lawsuit_id),
    'publication_id', d.publication_id, 'done_at', d.done_at, 'done_reason', d.done_reason,
    'previous_due_on', d.previous_due_on,
    'brought', (select jsonb_build_object('source', b.source, 'at', b.created_at)
                from ops.import_rows r join ops.import_batches b on b.id = r.batch_id
                where d.previous_due_on is not null and r.deadline_id = d.id and r.outcome = 'queued'
                order by b.created_at limit 1),
    'may_repeat', (select jsonb_build_object('id', t.id, 'title', t.title,
                                             'day', coalesce(t.confirmed_on, least(t.due_on, t.previous_due_on)),
                                             'brought', t.previous_due_on is not null)
                   from lawsuits.deadlines t
                   where d.status in ('counting', 'to_confirm', 'open', 'review')
                     and t.org_id = d.org_id and t.status in ('counting', 'to_confirm', 'open', 'review')
                     and (t.id = d.may_repeat or t.may_repeat = d.id)
                   order by t.created_at, t.id limit 1))
$$;
