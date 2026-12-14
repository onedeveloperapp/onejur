-- The court's system OneJur named for a planned lawsuit, waiting for a person of the firm to approve it (TB-017).
create or replace function private.attention_system_approve() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select l.org_id, 'lawsuit', l.id::text, l.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('system', l.system), null::core.firm_function[]
  from lawsuits.lawsuits l
  where l.status = 'planned' and l.system is not null and l.system_approved_at is null
    and l.system_refused_reason is null
$$;
