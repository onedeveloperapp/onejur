-- The deadlines counted that wait for who looks after the deadlines (parity TB-037), due on the day the rule gave; one
-- brought from the previous system, on the earlier of the rule's day and the previous system's (TB-044). The same
-- values private.deadline_lines opens the line with (the day is its due_at; it shows from when it opened).
create or replace function private.attention_deadline_confirm() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, 'deadline', d.id::text, d.case_id, null::uuid, null::timestamptz,
         least(d.due_on, d.previous_due_on)::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.deadlines d
  where d.status = 'to_confirm'
$$;
