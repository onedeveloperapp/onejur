-- The planned lawsuits nobody confirmed yet (parity TB-016): where the firm asked a person to check what OneJur plans
-- (create_lawsuits), or where the plan left something to check (the domicile, the court, the comarca, a birth). The one
-- fact worker.lawsuit_plan_save opens the line lawsuits.plan_check by, api.lawsuit_save closes it by, and the hourly
-- check reads.
create or replace function private.attention_lawsuit_plan() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select l.org_id, 'lawsuit', l.id::text, l.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.lawsuits l
  where l.status = 'planned' and l.confirmed_at is null
$$;
