-- One bill with what its panels need (FI-026 to FI-028, FI-036), to who reads the books: its fields, whether it may
-- still be edited (open with nothing paid), each payment (what it paid of the bill, what came above it and how that was
-- split, the discount, by whom, undone or not, the account, the statement's line it was read from), the late terms of its case's fee contract, and of a bill
-- to receive its reminders: whether the firm's are on and it said how its client pays it, whom it reminds (the person
-- chosen, else its case's client), OneJur's proposal when it has nobody (the only person of the firm with the bill's
-- name, for a person to confirm), the people of its case, and the steps kept; and the client's receipt of its latest
-- payment (its paper, where it stands, whether "Emitir" was asked, and the code that shows it once issued), so the
-- bill issues and shows it (the review of 2026-12-17, financeiro-17). Null for a bill of another firm or below the
-- level that reads the books.
create or replace function api.fin_bill(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id, 'direction', b.direction, 'status', b.status, 'counterparty', b.counterparty,
    'description', b.description, 'category_id', b.category_id,
    'category_name', (select c.name from fin.categories c where c.id = b.category_id),
    'cost_center_id', b.cost_center_id, 'case_id', b.case_id,
    'case_number', (select k.number from cases.cases k where k.id = b.case_id),
    'person_id', b.person_id, 'cents', b.cents, 'paid_cents', b.paid_cents, 'rest_cents', b.cents - b.paid_cents,
    'due_on', b.due_on, 'competence_on', b.competence_on, 'paid_on', b.paid_on, 'typed_line', b.typed_line, 'barcode', b.barcode,
    'file_id', b.file_id, 'series_id', b.series_id, 'series_index', b.series_index, 'series_total', b.series_total,
    'source', b.source, 'by_one', b.by_one, 'closed_reason', b.closed_reason, 'pay_link', b.pay_link,
    'remind_off_reason', b.remind_off_reason,
    'editable', b.status = 'open' and b.paid_cents = 0
                and not exists (select 1 from fin.bill_payments p where p.bill_id = b.id and p.undone_at is null),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'paid_on', p.paid_on, 'base_cents', p.base_cents, 'extra_cents', p.extra_cents,
               'discount_cents', p.discount_cents, 'fine_cents', p.fine_cents, 'interest_cents', p.interest_cents,
               'split_by', p.split_by, 'by_one', p.by_one, 'undone', p.undone_at is not null,
               'line', (select e.statement_line_id from fin.entries e where e.id = p.entry_id),
               'account', (select a.name from fin.entries e join fin.accounts a on a.id = e.account_id
                           where e.id = p.entry_id))
             order by p.paid_on, p.created_at)
      from fin.bill_payments p where p.bill_id = b.id), '[]'::jsonb),
    'receipt', (select jsonb_build_object('id', cp.id, 'status', cp.status, 'requested', cp.requested_at is not null,
                                          'code', d.code)
                from fin.client_papers cp
                join fin.bill_payments bp on bp.id = cp.payment_id
                left join docs.issued_documents d on d.id = cp.issued_document_id
                where bp.bill_id = b.id and cp.kind = 'recibo'
                order by cp.created_at desc limit 1),
    'terms', (select jsonb_build_object('fine_percent', f.late_fine_percent, 'interest_percent', f.late_interest_percent)
              from fin.case_finance f where f.case_id = b.case_id and b.source in ('fees', 'act')),
    'reminder', case when b.direction = 'receive' then jsonb_build_object(
      'on', coalesce(s.reminders_on, false),
      'way_to_pay', s.pix_key is not null or s.pay_link is not null or b.pay_link is not null,
      'client', (select jsonb_build_object('person_id', p.id, 'name', p.full_name, 'chosen', b.person_id is not null,
                                           'phone', private.wa_of(p.phone) is not null)
                 from core.people p where p.id = (private.finance_bill_client(b.id)).person_id),
      'proposal', case when b.person_id is null and b.case_id is null and b.counterparty is not null then (
        select jsonb_build_object('person_id', min(p.id::text), 'name', min(p.full_name))
        from core.people p
        where p.org_id = b.org_id and lower(btrim(p.full_name)) = lower(btrim(b.counterparty))
        having count(*) = 1) end,
      'case_people', coalesce((
        select jsonb_agg(jsonb_build_object('person_id', p.id, 'name', p.full_name) order by x.position, p.full_name)
        from cases.parties x join core.people p on p.id = x.person_id
        where x.case_id = b.case_id), '[]'::jsonb),
      'steps', coalesce((
        select jsonb_agg(jsonb_build_object('step', r.occurrence, 'state', r.state, 'reason', r.reason,
                                            'at', r.reserved_at) order by r.reserved_at)
        from ops.outbound_notices r
        where r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill' and r.subject_id = b.id::text),
        '[]'::jsonb)) end)
  from fin.bills b
  left join fin.firm_settings s on s.org_id = b.org_id
  where b.id = p_id and b.org_id = private.firm() and private.aal_ok() and private.finance_reads()
$$;
