-- A task as a card of the board, the case and the Hoje (parity TR-027, TR-037, TR-038): its words, whose it is, its day
-- as text, where it came from (the case's number, the conversation's name), its checklist's count, its comments, whether
-- it waits for a task still open and the POP that made it. Ids, numbers and the firm's own words only.
create or replace function private.task_card(t work.tasks) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id, 'title', t.title, 'column_id', t.column_id, 'position', t.position,
    'owner_id', t.owner_id,
    'owner', (select nullif(btrim(p.display_name), '') from core.profiles p where p.id = t.owner_id),
    'by_one', t.by_one, 'one_work', t.own_work, 'due_on', t.due_on::text, 'origin', t.origin,
    'case_id', t.case_id, 'case_number', (select c.number from cases.cases c where c.id = t.case_id),
    'conversation_id', t.conversation_id,
    'conversation', (select coalesce(nullif(btrim(pe.full_name), ''), nullif(btrim(v.profile_name), ''))
                     from msg.conversations v left join core.people pe on pe.id = v.person_id
                     where v.id = t.conversation_id),
    'checklist_done', (select count(*)::int from work.task_checklist_items i where i.task_id = t.id and i.done_at is not null),
    'checklist_total', (select count(*)::int from work.task_checklist_items i where i.task_id = t.id),
    'comments', (select count(*)::int from work.task_comments m where m.task_id = t.id),
    'waits_open', coalesce((select w.done_at is null from work.tasks w where w.id = t.waits_for), false),
    'offset_code', t.offset_code, 'step', t.step_position,
    'pop', (select x.name from work.pop_runs r join work.pops x on x.id = r.pop_id where r.id = t.pop_run_id),
    'trigger', (select r.trigger from work.pop_runs r where r.id = t.pop_run_id),
    'deadline_id', t.deadline_id,
    'done_at', t.done_at, 'updated_at', t.updated_at)
$$;
