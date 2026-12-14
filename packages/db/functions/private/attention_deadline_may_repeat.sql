-- The predicate of lawsuits.deadline_may_repeat (the hourly check of attention; parity TB-044): each deadline brought
-- from the previous system that may repeat another of its lawsuit, while it waits for its confirmation and the other
-- is open, due on the earlier of its days.
create or replace function private.attention_deadline_may_repeat() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, 'deadline', d.id::text, d.case_id, null::uuid, null::timestamptz,
         least(d.due_on, d.previous_due_on)::timestamptz, null::timestamptz, jsonb_build_object('twin', d.may_repeat),
         null::core.firm_function[]
  from lawsuits.deadlines d
  join lawsuits.deadlines t on t.id = d.may_repeat and t.org_id = d.org_id
  where d.status in ('counting', 'to_confirm', 'review') and t.status in ('counting', 'to_confirm', 'open', 'review')
$$;
