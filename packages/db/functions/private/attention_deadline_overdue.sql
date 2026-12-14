-- The open deadlines (parity TB-046): each one past its day shows from the day after it, due on its day. The same values
-- private.deadline_lines opens the line with, so the hourly check finds nothing to correct.
create or replace function private.attention_deadline_overdue() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, 'deadline', d.id::text, d.case_id, null::uuid, private.brasilia_start(d.confirmed_on + 1),
         d.confirmed_on::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.deadlines d
  where d.status = 'open' and d.confirmed_on is not null
$$;
