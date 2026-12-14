-- The class and subject OneJur proposed for a lawsuit of an area, waiting for a lawyer to confirm them (TB-019).
create or replace function private.attention_class_confirm() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select l.org_id, 'lawsuit', l.id::text, l.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id
  where l.status = 'planned' and c.area_id is not null and l.class_name is not null and l.class_confirmed_at is null
$$;
