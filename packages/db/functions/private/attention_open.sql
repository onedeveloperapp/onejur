-- Opens, or keeps open with its fresh values, what waits for a person (docs/PLANO.md 4.2): one row per firm, kind and
-- subject. Called by the command that owns the fact, in its transaction. A person opens only for their own firm. The
-- functions it waits for are the kind's, or those the command names (an approval, for who its task named).
drop function if exists private.attention_open(text, uuid, text, text, uuid, uuid, timestamptz, timestamptz, timestamptz, jsonb);
create or replace function private.attention_open(
  p_kind text,
  p_org uuid,
  p_subject_type text,
  p_subject_id text,
  p_case uuid default null,
  p_for_user uuid default null,
  p_due_at timestamptz default null,
  p_late_at timestamptz default null,
  p_shows_from timestamptz default null,
  p_detail jsonb default '{}'::jsonb,
  p_for_functions core.firm_function[] default null
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k ref.attention_kinds;
  v_id bigint;
begin
  select * into k from ref.attention_kinds where kind = p_kind;
  if k.kind is null then
    raise exception 'attention_kind_unknown' using errcode = '22023', detail = p_kind;
  end if;
  if auth.uid() is not null and p_org is distinct from private.firm() then
    raise exception 'attention_other_firm' using errcode = '42501';
  end if;
  insert into ops.attention (org_id, kind, subject_type, subject_id, case_id, for_user, for_functions, module_key,
                             shows_from, due_at, late_at, detail)
  values (p_org, p_kind, p_subject_type, p_subject_id, p_case, p_for_user, coalesce(p_for_functions, k.for_functions),
          k.module_key, coalesce(p_shows_from, now()), p_due_at, p_late_at, coalesce(p_detail, '{}'::jsonb))
  on conflict (org_id, kind, subject_type, subject_id) do update
  set case_id = excluded.case_id, for_user = excluded.for_user, for_functions = excluded.for_functions,
      shows_from = excluded.shows_from, due_at = excluded.due_at, late_at = excluded.late_at, detail = excluded.detail
  returning id into v_id;
  return v_id;
end
$$;
