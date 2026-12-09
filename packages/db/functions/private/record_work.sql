-- Records an act Onejuri did by itself, beside its audit event, in the command where it acted (docs/PLANO.md 4.2).
-- assisted: a person confirmed what Onejuri prepared. Returns the record's id.
create or replace function private.record_work(
  p_kind text,
  p_org uuid,
  p_case uuid default null,
  p_subject_type text default null,
  p_subject_id text default null,
  p_assisted boolean default false,
  p_module_key text default null
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  if not exists (select 1 from ref.work_kinds where kind = p_kind) then
    raise exception 'work_kind_unknown' using errcode = '22023', detail = p_kind;
  end if;
  if auth.uid() is not null and p_org is distinct from private.firm() then
    raise exception 'work_other_firm' using errcode = '42501';
  end if;
  insert into ops.work_ledger (org_id, kind, case_id, subject_type, subject_id, assisted, module_key)
  values (p_org, p_kind, p_case, p_subject_type, p_subject_id, coalesce(p_assisted, false), p_module_key)
  returning id into v_id;
  return v_id;
end
$$;
