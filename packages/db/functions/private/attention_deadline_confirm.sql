-- The deadlines counted that wait for who looks after the deadlines (parity TB-037), due on the day the rule gave.
create or replace function private.attention_deadline_confirm() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, 'deadline', d.id::text, d.case_id, null::uuid, d.due_on::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.deadlines d
  where d.status = 'to_confirm'
$$;
