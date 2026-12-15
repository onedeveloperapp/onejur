-- A sócio, a lawyer or the controladoria who reads the books sets a case's fees (FI-044): of a contract signed outside
-- OneJur or a case imported, by hand, or with "Usar os termos do escritório" (from_terms: the terms in force for the
-- case). Never once its bills were written. Where the books are open, OneJur writes the bills (fin.fees_on_contract,
-- keyed by the case), and a case in court no longer waits for fees. With the second factor. Answers the source.
create or replace function api.fin_case_fees_save(p_case uuid, p_fields jsonb) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('view', false);
  c cases.cases;
  t fin.fee_terms;
  f record;
  v_source text;
begin
  if coalesce(private.firm_function()::text, '') not in ('socio', 'advogado', 'controladoria') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into c from cases.cases x where x.id = p_case and x.org_id = firm;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from fin.case_finance x where x.case_id = c.id and x.bills_at is not null) then
    raise exception 'fees_billed' using errcode = '22023';
  end if;
  if coalesce(p_fields ->> 'from_terms', '') = 'true' then
    t := private.finance_terms_for(c.id);
    if t.id is null then
      raise exception 'no_terms' using errcode = '22023';
    end if;
    v_source := 'terms';
    select t.entry_cents, t.installments, t.installment_cents, t.monthly_cents, t.monthly_months, t.success_percent,
           t.success_min_cents, t.settlement_percent, t.hearing_cents, t.appeal_cents, t.late_fine_percent,
           t.late_interest_percent
      into f;
  else
    v_source := 'person';
    select * into f from private.finance_fees_of(p_fields);
  end if;
  insert into fin.case_finance as cf (case_id, org_id, terms_id, fees_source, entry_cents, installments,
    installment_cents, monthly_cents, monthly_months, success_percent, success_min_cents, settlement_percent,
    hearing_cents, appeal_cents, late_fine_percent, late_interest_percent, fees_set_by, fees_set_at, updated_at)
  values (c.id, firm, t.id, v_source, f.entry_cents, f.installments, f.installment_cents, f.monthly_cents,
    f.monthly_months, f.success_percent, f.success_min_cents, f.settlement_percent, f.hearing_cents, f.appeal_cents,
    f.late_fine_percent, f.late_interest_percent, auth.uid(), now(), now())
  on conflict (case_id) do update
  set terms_id = excluded.terms_id, fees_source = excluded.fees_source, entry_cents = excluded.entry_cents,
      installments = excluded.installments, installment_cents = excluded.installment_cents,
      monthly_cents = excluded.monthly_cents, monthly_months = excluded.monthly_months,
      success_percent = excluded.success_percent, success_min_cents = excluded.success_min_cents,
      settlement_percent = excluded.settlement_percent, hearing_cents = excluded.hearing_cents,
      appeal_cents = excluded.appeal_cents, late_fine_percent = excluded.late_fine_percent,
      late_interest_percent = excluded.late_interest_percent, fees_set_by = excluded.fees_set_by,
      fees_set_at = excluded.fees_set_at, updated_at = excluded.updated_at;
  perform private.enqueue('fin.fees_on_contract', c.id::text, firm);
  perform private.finance_fees_missing(c.id);
  perform private.record_audit('fin.case_fees_set', firm, 'case', c.id::text,
    jsonb_build_object('source', v_source, 'terms', t.id));
  perform private.record_event('case', c.id::text, firm, 'case.fees_set', jsonb_build_object('source', v_source));
  return v_source;
end
$$;
