-- Records an act OneJur did by itself, beside its audit event, in the command where it acted (docs/PLANO.md 4.2).
-- assisted: a person confirmed what OneJur prepared. Returns the record's id.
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
  v_test boolean;
  v_assisted boolean := coalesce(p_assisted, false);
begin
  if not exists (select 1 from ref.work_kinds where kind = p_kind) then
    raise exception 'work_kind_unknown' using errcode = '22023', detail = p_kind;
  end if;
  if auth.uid() is not null and p_org is distinct from private.firm() then
    raise exception 'work_other_firm' using errcode = '42501';
  end if;
  -- A test firm's act, or one of a test case, is counted apart (TR-049).
  v_test := coalesce((select k.is_test from cases.cases k where k.id = p_case), false)
            or exists (select 1 from core.firm_entitlements e where e.org_id = p_org and e.test_since is not null);
  insert into ops.work_ledger (org_id, kind, case_id, subject_type, subject_id, assisted, module_key, is_test)
  values (p_org, p_kind, p_case, p_subject_type, p_subject_id, v_assisted, p_module_key, v_test)
  returning id into v_id;
  -- The month's summary moves with the act, so a count and the list beside it agree at once (the Hoje said "0 no mês"
  -- over the acts it listed, 2026-12-15); the hourly rollup counts the month again from the ledger, an undone act too.
  insert into ops.work_months as w (org_id, month, kind, acts, assisted, tests, minutes)
  select p_org, date_trunc('month', now() at time zone 'America/Sao_Paulo')::date, k.kind,
         (not v_test and not v_assisted)::int, (not v_test and v_assisted)::int, v_test::int,
         case when not v_test and not v_assisted then k.minutes else 0 end
  from ref.work_kinds k
  where k.kind = p_kind and k.counts
  on conflict (org_id, month, kind) do update
    set acts = w.acts + excluded.acts, assisted = w.assisted + excluded.assisted, tests = w.tests + excluded.tests,
        minutes = w.minutes + excluded.minutes;
  return v_id;
end
$$;
