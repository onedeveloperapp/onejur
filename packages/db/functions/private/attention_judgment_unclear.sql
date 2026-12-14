-- A decision whose words do not say whether it is the lawsuit's judgment, waiting for a person (parity TB-028).
create or replace function private.attention_judgment_unclear() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select p.org_id, 'publication', p.id::text, p.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.publications p
  where p.judgment_asked_at is not null and p.judgment is null and p.lawsuit_id is not null
$$;
