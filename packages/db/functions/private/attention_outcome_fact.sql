-- The facts OneJur read of a lawsuit's outcome that wait for a person's confirmation (parity TB-063).
create or replace function private.attention_outcome_fact() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select distinct on (f.publication_id) f.org_id, 'publication', f.publication_id::text, f.case_id, null::uuid,
         null::timestamptz, null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.facts f
  where f.status = 'to_confirm' and f.publication_id is not null
$$;
