-- What the books' settings card of the clients' money and the fees reads (FI-041, FI-053), to who reads the books: the
-- firm's path for the money a court releases, the fee terms in force (each with its cut: for every case, an area, a
-- kind of case, a module the firm has), the firm's areas and modules to cut them by, and whether who reads may change
-- them (the terms, who decides for the firm; the path, who configures the books). A module is said by its name, never
-- its key (the review of 2026-12-17, financeiro-28). To who decides, also the firm's fee contract (its name) and the
-- latest reading of its fee terms (FI-042): whether it waits, was read, was no fee contract or failed, the values the
-- rule kept, the fields read and the ones the words did not say, what to check, and whether it is of the contract as
-- it is now.
drop function if exists api.fin_money_settings();
create or replace function api.fin_money_settings() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.aal_ok() and private.finance_reads() then jsonb_build_object(
    'path', coalesce((select s.money_path from fin.firm_settings s where s.org_id = private.firm()), 'firm'),
    'configures', private.finance_level() = 'configure',
    'decides', private.decides(),
    'contract', case when private.decides() then (
      select c ->> 'name' from private.firm_contract_model(private.firm()) c) end,
    'reading', case when private.decides() then (
      select jsonb_build_object('status', r.status, 'code', r.code, 'model', r.model_name, 'fees', r.fees,
               'read', to_jsonb(r.read_fields), 'dropped', to_jsonb(r.dropped_fields), 'note', r.note,
               'asked_at', r.asked_at, 'finished_at', r.finished_at,
               'current', coalesce(r.model_id = (c ->> 'id')::uuid and r.model_hash = c ->> 'hash', false))
      from fin.fee_terms_readings r
        left join private.firm_contract_model(r.org_id) c on true
      where r.org_id = private.firm()) end,
    'terms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'area_id', t.area_id, 'area', a.name, 'case_type', t.case_type, 'module_key', t.module_key,
               'module', mo.name,
               'entry_cents', t.entry_cents, 'installments', t.installments, 'installment_cents', t.installment_cents,
               'monthly_cents', t.monthly_cents, 'monthly_months', t.monthly_months,
               'success_percent', t.success_percent, 'success_min_cents', t.success_min_cents,
               'settlement_percent', t.settlement_percent, 'hearing_cents', t.hearing_cents,
               'appeal_cents', t.appeal_cents, 'late_fine_percent', t.late_fine_percent,
               'late_interest_percent', t.late_interest_percent, 'confirmed_at', t.confirmed_at)
             order by t.module_key nulls first, a.name nulls first, t.case_type nulls first)
      from fin.fee_terms t left join core.firm_areas a on a.id = t.area_id
        left join ref.modules mo on mo.key = t.module_key
      where t.org_id = private.firm() and t.archived_at is null and t.incident is null), '[]'::jsonb),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.name)
                       from core.firm_areas a where a.org_id = private.firm()
                         and a.removed_at is null), '[]'::jsonb),
    'modules', coalesce((select jsonb_agg(jsonb_build_object('key', m.module_key, 'name', r.name)
                                   order by r.position, r.name)
                         from core.firm_modules m join ref.modules r on r.key = m.module_key
                         where m.org_id = private.firm()), '[]'::jsonb)) end
$$;
