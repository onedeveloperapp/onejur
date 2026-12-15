-- The money tab of a case (FI-052, FI-065), read only when it opens: to anybody of the firm who reads the cases' costs
-- (from the level "costs" up), the case's costs, who paid each and who owes it; to who reads the books, besides, the
-- case's fees (the terms they came from, whether OneJur wrote their bills), whether the firm has terms for the case, the
-- splits with colleagues in force, the case's bills to receive (with what is still owed and the contract's fine and
-- interest the screen says on a late one), its receipts, the path its released money takes, whether money is expected
-- and the releases received. Never in a support visit, which reads none of the books. Null for a case of another firm.
drop function if exists api.case_tab_dinheiro(uuid);
create or replace function api.case_tab_dinheiro(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with v as (select private.finance_level() as level, private.finance_reads() as reads,
                    private.finance_opened_on(private.firm()) as opened_on),
  c as (select k.* from cases.cases k where k.id = p_case and k.org_id = private.firm() and private.aal_ok())
  select jsonb_build_object(
    'level', v.level,
    'books_open', v.opened_on is not null,
    'costs', case when v.level <> 'none' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'description', x.description, 'cents', x.cents, 'spent_on', x.spent_on,
               'paid_by', x.paid_by, 'owed_by', x.owed_by, 'has_file', x.file_id is not null,
               'absorbed', x.absorbed_at is not null,
               'bill_status', case when v.reads then (select b.status from fin.bills b where b.id = x.bill_id) end)
             order by x.spent_on desc, x.created_at desc)
      from fin.case_costs x where x.case_id = c.id), '[]'::jsonb) end,
    'fees', case when v.reads then (
      select jsonb_build_object(
               'source', f.fees_source, 'set_at', f.fees_set_at, 'bills_at', f.bills_at,
               'entry_cents', f.entry_cents, 'installments', f.installments, 'installment_cents', f.installment_cents,
               'monthly_cents', f.monthly_cents, 'monthly_months', f.monthly_months,
               'success_percent', f.success_percent, 'success_min_cents', f.success_min_cents,
               'settlement_percent', f.settlement_percent, 'hearing_cents', f.hearing_cents,
               'appeal_cents', f.appeal_cents, 'late_fine_percent', f.late_fine_percent,
               'late_interest_percent', f.late_interest_percent)
      from fin.case_finance f where f.case_id = c.id and f.fees_set_at is not null) end,
    'has_terms', case when v.reads then (private.finance_terms_for(c.id)).id is not null end,
    'splits', case when v.reads then coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'bar_registration', s.bar_registration,
                                          'percent', s.percent) order by s.created_at)
      from fin.fee_splits s where s.case_id = c.id and s.ended_at is null), '[]'::jsonb) end,
    'bills', case when v.reads then coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'source', b.source, 'origin_key', b.origin_key, 'description', b.description,
               'status', b.status, 'cents', b.cents, 'paid_cents', b.paid_cents, 'due_on', b.due_on,
               'paid_on', b.paid_on, 'by_one', b.by_one,
               'receipt', (select jsonb_build_object('id', pp.id, 'status', pp.status,
                                                     'requested', pp.requested_at is not null, 'code', d.code)
                           from fin.bill_payments bp
                           join fin.client_papers pp on pp.payment_id = bp.id and pp.kind = 'recibo'
                           left join docs.issued_documents d on d.id = pp.issued_document_id
                           where bp.bill_id = b.id
                           order by bp.created_at desc limit 1))
             order by b.due_on, b.created_at)
      from fin.bills b where b.case_id = c.id and b.direction = 'receive'
        and b.status in ('open', 'paid')), '[]'::jsonb) end,
    'path', case when v.reads then (select jsonb_build_object('path', m.path, 'chosen_by', m.chosen_by,
                                                              'court_accepts', m.court_accepts,
                                                              'case_choice', (select f.money_path from fin.case_finance f
                                                                              where f.case_id = c.id))
                                    from private.finance_money_path(c.id) m) end,
    'money_expected', exists (
      select 1 from lawsuits.facts f
      where f.case_id = c.id and f.status <> 'corrected'
        and (f.kind in ('acordo', 'deposito', 'alvara') or (f.kind = 'sentenca' and f.result in ('procedente', 'parcial')))),
    'lawsuits', case when v.reads then coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'cnj', l.cnj, 'court', l.court) order by l.created_at)
      from lawsuits.lawsuits l where l.case_id = c.id), '[]'::jsonb) end,
    'alvaras', case when v.reads then coalesce((
      select jsonb_agg(jsonb_build_object('fact', f.id, 'lawsuit', f.lawsuit_id, 'cents', f.cents,
                                          'received_on', f.received_on, 'received_cents', f.received_cents,
                                          'release', (select r.status from fin.releases r where r.fact_id = f.id))
             order by f.created_at)
      from lawsuits.facts f where f.case_id = c.id and f.kind = 'alvara' and f.status <> 'corrected'), '[]'::jsonb) end
  )
  from c cross join v
$$;
