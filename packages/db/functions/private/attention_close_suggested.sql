-- The cases whose lawsuits were all archived for good, where the firm keeps the closing for a person (parity TB-069).
create or replace function private.attention_close_suggested() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select c.org_id, 'case', c.id::text, c.id, null::uuid, null::timestamptz, null::timestamptz, null::timestamptz,
         '{}'::jsonb, null::core.firm_function[]
  from cases.cases c
  where c.stage not in ('closed', 'refused')
    and exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id)
    and not exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id
                    and (l.status <> 'filed' or not exists (select 1 from lawsuits.facts f where f.lawsuit_id = l.id
                                                            and f.kind = 'arquivamento' and f.status = 'kept')))
$$;
