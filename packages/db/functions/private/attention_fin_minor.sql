-- The predicate of fin.parte_de_menor (the hourly check of attention): each minor's part with no order of the judge
-- yet.
create or replace function private.attention_fin_minor() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'share', s.id::text, s.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('cents', s.gross_cents), null::core.firm_function[]
  from fin.shares s
  where s.status = 'minor' and s.minor_order is null
$$;
