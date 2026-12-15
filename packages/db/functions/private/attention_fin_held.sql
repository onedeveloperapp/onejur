-- The predicate of fin.parte_retida (the hourly check of attention): each part held for a sócio to decide.
create or replace function private.attention_fin_held() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'share', s.id::text, s.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('cents', s.held_cents), null::core.firm_function[]
  from fin.shares s
  where s.status = 'held'
$$;
