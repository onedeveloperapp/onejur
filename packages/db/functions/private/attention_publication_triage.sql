-- The publications nobody triaged once OneJur's reading ended (parity TB-024, TB-031): the line the reading opens and a
-- person's triage closes.
create or replace function private.attention_publication_triage() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select p.org_id, 'publication', p.id::text, p.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.publications p
  where p.category is null and p.read_status in ('read', 'failed', 'none')
$$;
