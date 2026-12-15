-- The firm's bills, a page at a time (FI-029), to who reads the books: by view (pagar and receber, the open ones of each
-- way; vencidas, to pay past their day; cobrar, to receive past their day, to charge or inform; pagas; fechadas: the
-- cancelled, renegotiated and written off), a search over who, what, the category and the case's number, and an order
-- (vencimento: the open by their day, the others the latest first; valor: what is still owed, the largest first). Each
-- row already with what its panels and its line say: what is still owed, its payments' fine and interest (split or not,
-- by whom), the case's fee contract's late terms for a fee of a case, its client's receipt, whom it reminds and the steps
-- of its reminders, the series or the import it came from. `total` counts the filter's rows.
drop function if exists api.fin_bills(text, text, text, int, int);
create or replace function api.fin_bills(p_view text, p_query text, p_order text, p_page int, p_size int)
returns table (
  id uuid,
  direction text,
  status text,
  counterparty text,
  description text,
  category_id uuid,
  category_name text,
  center_name text,
  case_id uuid,
  case_number int,
  client_name text,
  client_chosen boolean,
  cents bigint,
  paid_cents bigint,
  rest_cents bigint,
  due_on text,
  competence_on text,
  paid_on text,
  typed_line text,
  file_id uuid,
  series_id uuid,
  series_index int,
  series_total int,
  source text,
  by_one boolean,
  closed_reason text,
  extra_cents bigint,
  discount_cents bigint,
  fine_cents bigint,
  interest_cents bigint,
  unsplit_cents bigint,
  split_contract boolean,
  late_fine_percent numeric,
  late_interest_percent numeric,
  receipt text,
  remind_off_reason text,
  pay_link text,
  steps jsonb,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits,
           private.brasilia_today() as today
  ),
  rows as (
    select b.*, c.name as category_name, x.name as center_name, k.number as case_number,
           b.cents - b.paid_cents as rest
    from fin.bills b
    left join fin.categories c on c.id = b.category_id
    left join fin.cost_centers x on x.id = b.cost_center_id
    left join cases.cases k on k.id = b.case_id
    cross join q
    where b.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and case coalesce(p_view, 'pagar')
        when 'receber' then b.status = 'open' and b.direction = 'receive'
        when 'vencidas' then b.status = 'open' and b.direction = 'pay' and b.due_on < q.today
        when 'cobrar' then b.status = 'open' and b.direction = 'receive' and b.due_on < q.today
        when 'pagas' then b.status = 'paid'
        when 'fechadas' then b.status in ('cancelled', 'renegotiated', 'written_off')
        else b.status = 'open' and b.direction = 'pay'
      end
      and (q.text is null
           or b.counterparty ilike '%' || q.text || '%'
           or b.description ilike '%' || q.text || '%'
           or c.name ilike '%' || q.text || '%'
           or (q.digits is not null and k.number::text = q.digits))
  ),
  page as (
    select r.*, count(*) over () as total
    from rows r
    order by
      case when p_order = 'valor' then r.rest end desc nulls last,
      case when r.status = 'open' then r.due_on end asc nulls last,
      case when r.status <> 'open' then coalesce(r.paid_on, r.closed_at::date, r.due_on) end desc nulls last,
      r.created_at desc, r.id
    limit greatest(least(coalesce(p_size, 100), 200), 1)
    offset greatest(coalesce(p_page, 1) - 1, 0) * greatest(least(coalesce(p_size, 100), 200), 1)
  )
  select p.id, p.direction, p.status, p.counterparty, p.description, p.category_id, p.category_name, p.center_name,
         p.case_id, p.case_number,
         case when p.direction = 'receive'
              then coalesce((select pp.full_name from core.people pp where pp.id = p.person_id),
                            (private.finance_case_client(p.case_id)).name) end,
         p.person_id is not null,
         p.cents, p.paid_cents, p.rest, p.due_on::text, p.competence_on::text, p.paid_on::text, p.typed_line, p.file_id, p.series_id,
         p.series_index, p.series_total, p.source, p.by_one, p.closed_reason,
         coalesce(m.extra, 0), coalesce(m.discount, 0), coalesce(m.fine, 0), coalesce(m.interest, 0),
         coalesce(m.unsplit, 0), coalesce(m.by_contract, false),
         case when p.case_id is not null and p.source in ('fees', 'act') then f.late_fine_percent end,
         case when p.case_id is not null and p.source in ('fees', 'act') then f.late_interest_percent end,
         (select cp.status from fin.client_papers cp
          join fin.bill_payments bp on bp.id = cp.payment_id
          where bp.bill_id = p.id and cp.kind = 'recibo'
          order by cp.created_at desc limit 1),
         p.remind_off_reason, p.pay_link,
         case when p.direction = 'receive' then coalesce((
           select jsonb_agg(jsonb_build_object('step', r.occurrence, 'state', r.state, 'reason', r.reason,
                                               'at', r.reserved_at) order by r.reserved_at)
           from ops.outbound_notices r
           where r.kind = 'fin.bill_reminder' and r.subject_type = 'fin_bill' and r.subject_id = p.id::text),
           '[]'::jsonb) end,
         p.total
  from page p
  left join fin.case_finance f on f.case_id = p.case_id
  left join lateral (
    select sum(y.extra_cents)::bigint as extra, sum(y.discount_cents)::bigint as discount,
           sum(y.fine_cents)::bigint as fine, sum(y.interest_cents)::bigint as interest,
           sum(case when y.split_by is null then y.extra_cents else 0 end)::bigint as unsplit,
           bool_or(y.split_by = 'contract') as by_contract
    from fin.bill_payments y where y.bill_id = p.id and y.undone_at is null
  ) m on true
  order by
    case when p_order = 'valor' then p.rest end desc nulls last,
    case when p.status = 'open' then p.due_on end asc nulls last,
    case when p.status <> 'open' then coalesce(p.paid_on, p.closed_at::date, p.due_on) end desc nulls last,
    p.created_at desc, p.id
$$;
