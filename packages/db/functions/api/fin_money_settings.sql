-- What the books' settings card of the clients' money and the fees reads (FI-041, FI-053), to who reads the books: the
-- firm's path for the money a court releases, the fee terms in force (each with its cut: for every case, an area, a
-- kind of case, a module the firm has), the firm's areas and modules to cut them by, and whether who reads may change
-- them (the terms, who decides for the firm; the path, who configures the books).
drop function if exists api.fin_money_settings();
create or replace function api.fin_money_settings() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.aal_ok() and private.finance_reads() then jsonb_build_object(
    'path', coalesce((select s.money_path from fin.firm_settings s where s.org_id = private.firm()), 'firm'),
    'configures', private.finance_level() = 'configure',
    'decides', private.decides(),
    'terms', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'area_id', t.area_id, 'area', a.name, 'case_type', t.case_type, 'module_key', t.module_key,
               'entry_cents', t.entry_cents, 'installments', t.installments, 'installment_cents', t.installment_cents,
               'monthly_cents', t.monthly_cents, 'monthly_months', t.monthly_months,
               'success_percent', t.success_percent, 'success_min_cents', t.success_min_cents,
               'settlement_percent', t.settlement_percent, 'hearing_cents', t.hearing_cents,
               'appeal_cents', t.appeal_cents, 'late_fine_percent', t.late_fine_percent,
               'late_interest_percent', t.late_interest_percent, 'confirmed_at', t.confirmed_at)
             order by t.module_key nulls first, a.name nulls first, t.case_type nulls first)
      from fin.fee_terms t left join core.firm_areas a on a.id = t.area_id
      where t.org_id = private.firm() and t.archived_at is null and t.incident is null), '[]'::jsonb),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.name)
                       from core.firm_areas a where a.org_id = private.firm()
                         and a.removed_at is null), '[]'::jsonb),
    'modules', coalesce((select jsonb_agg(m.module_key order by m.module_key)
                         from core.firm_modules m where m.org_id = private.firm()), '[]'::jsonb)) end
$$;
