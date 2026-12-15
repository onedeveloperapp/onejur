-- Who decides for the firm confirms how it charges (FI-041; plano do financeiro, decisão 4; general management first,
-- the owner, 2026-12-05): for every case, or for an area of the firm, a kind of case, or both, and for a module only
-- where the firm has it; the entry, installments and their value, the monthly fee and its months, the success share
-- (percent, minimum, a settlement's percent), the fee per hearing held and per appeal the firm makes, and the
-- contract's fine and interest. The terms in force for the same cut are archived, never deleted, and the new ones take
-- their place for the cases whose contract is signed from now on. With the second factor, never in a support visit;
-- the books may still be closed. Answers the terms.
create or replace function api.fin_fee_terms_save(p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure', false);
  v_area uuid;
  v_type text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'case_type', ''), '\s+', ' ', 'g')), '');
  v_module text := nullif(p_fields ->> 'module_key', '');
  f record;
  v_old uuid;
  v_id uuid;
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  begin
    v_area := nullif(p_fields ->> 'area_id', '')::uuid;
  exception when others then
    raise exception 'area_id' using errcode = '22023';
  end;
  if v_area is not null and not exists (select 1 from core.firm_areas a where a.id = v_area and a.org_id = firm
                                         and a.removed_at is null) then
    raise exception 'area_id' using errcode = '22023';
  end if;
  if v_type is not null and char_length(v_type) > 80 then
    raise exception 'case_type' using errcode = '22023';
  end if;
  if v_module is not null
     and not exists (select 1 from core.firm_modules m where m.org_id = firm and m.module_key = v_module) then
    raise exception 'module_key' using errcode = '22023';
  end if;
  select * into f from private.finance_fees_of(p_fields);
  select t.id into v_old from fin.fee_terms t
  where t.org_id = firm and t.archived_at is null and t.area_id is not distinct from v_area
    and t.case_type is not distinct from v_type and t.module_key is not distinct from v_module and t.incident is null
  for update;
  if v_old is not null then
    update fin.fee_terms set archived_at = now() where id = v_old;
  end if;
  insert into fin.fee_terms (org_id, area_id, case_type, module_key, entry_cents, installments, installment_cents,
                             monthly_cents, monthly_months, success_percent, success_min_cents, settlement_percent,
                             hearing_cents, appeal_cents, late_fine_percent, late_interest_percent, confirmed_by)
  values (firm, v_area, v_type, v_module, f.entry_cents, f.installments, f.installment_cents, f.monthly_cents,
          f.monthly_months, f.success_percent, f.success_min_cents, f.settlement_percent, f.hearing_cents,
          f.appeal_cents, f.late_fine_percent, f.late_interest_percent, auth.uid())
  returning id into v_id;
  perform private.record_audit('fin.fee_terms_saved', firm, 'fee_terms', v_id::text,
    jsonb_build_object('area', v_area, 'module', v_module, 'by_type', v_type is not null, 'replaced', v_old));
  return v_id;
end
$$;
