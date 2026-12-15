-- What the worker writes a case's fees from (FI-043, FI-044): the books' first day (null while closed), the day the
-- fees became bills (null until then), the case's fees when they are set, and, while they are not, the terms in force
-- for it (private.finance_terms_for) when its client signed the fee contract (a paper of kind fee_contract whose request
-- to sign is signed). Null for a case that is gone.
create or replace function worker.fin_fees_target(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'opened_on', private.finance_opened_on(c.org_id),
    'bills_at', cf.bills_at,
    'fees', case when cf.fees_set_at is not null then jsonb_build_object(
      'entryCents', cf.entry_cents, 'installments', cf.installments, 'installmentCents', cf.installment_cents,
      'monthlyCents', cf.monthly_cents, 'monthlyMonths', cf.monthly_months) end,
    'contract_signed', exists (
      select 1 from docs.case_papers p join docs.signature_envelopes e on e.paper_id = p.id and e.state = 'signed'
      where p.case_id = c.id and p.kind = 'fee_contract'),
    'terms', (select jsonb_build_object('id', t.id,
                'entryCents', t.entry_cents, 'installments', t.installments, 'installmentCents', t.installment_cents,
                'monthlyCents', t.monthly_cents, 'monthlyMonths', t.monthly_months)
              from private.finance_terms_for(c.id) t where t.id is not null)
  )
  from cases.cases c
  left join fin.case_finance cf on cf.case_id = c.id
  where c.id = p_case
$$;
