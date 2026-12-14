-- The open deadlines whose day passed with nothing said (parity TB-046): shown from the day after it.
create or replace function private.attention_deadline_overdue() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, 'deadline', d.id::text, d.case_id, null::uuid, d.confirmed_on::timestamptz, null::timestamptz,
         private.brasilia_start(d.confirmed_on + 1), '{}'::jsonb, null::core.firm_function[]
  from lawsuits.deadlines d
  where d.status = 'open' and d.confirmed_on < private.brasilia_today()
$$;
