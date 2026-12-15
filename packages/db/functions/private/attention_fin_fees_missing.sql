-- The predicate of fin.honorarios_faltando (the hourly check of attention): each case in court, not a test one, of a
-- firm whose books are open, with no fees set.
create or replace function private.attention_fin_fees_missing() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select c.org_id, 'case', c.id::text, c.id, null::uuid, null::timestamptz, null::timestamptz, null::timestamptz,
         '{}'::jsonb, null::core.firm_function[]
  from cases.cases c
  join fin.firm_settings s on s.org_id = c.org_id and s.opened_on is not null
  where c.stage = 'filed' and not c.is_test
    and not exists (select 1 from fin.case_finance f where f.case_id = c.id and f.fees_set_at is not null)
$$;
