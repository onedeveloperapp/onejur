-- The firms whose data OneJur read from a paper and nobody confirmed yet (parity ID-023): the one fact the reading
-- (private.fill_firm_office) opens the line core.office_confirm by, the confirmation or a save of the form closes it
-- by, and the hourly check reads.
create or replace function private.attention_office_confirm() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select p.org_id, 'firm_office', p.org_id::text, null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from core.firm_profile p
  where p.read is not null
$$;
