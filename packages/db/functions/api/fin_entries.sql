-- The firm's entries, a page at a time (FI-008), to who reads the books: by view (todos, receitas, despesas, cliente:
-- a client's money, separar: a client's money to set apart, socios, transferencias, automaticos: what OneJur wrote,
-- cancelados) and a search over who, what and the case's number; the newest day first. Every view but cancelados
-- leaves the cancelled out. Each row says who wrote it, a person or OneJur, the line of the statement it came from
-- (so what OneJur wrote is undone from the entry itself, the review of 2026-12-17, financeiro-11), and `total` counts
-- the filter's rows.
drop function if exists api.fin_entries(text, text, int, int);
create or replace function api.fin_entries(p_view text, p_query text, p_page int, p_size int)
returns table (
  id uuid,
  kind text,
  cents bigint,
  occurred_on text,
  competence_on text,
  account_id uuid,
  account_name text,
  account_kind text,
  category_name text,
  center_name text,
  counterparty text,
  description text,
  case_id uuid,
  case_number int,
  transfer_id uuid,
  by_one boolean,
  has_file boolean,
  apart boolean,
  in_custody boolean,
  cancelled_reason text,
  created_by_name text,
  line_id uuid,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select e.id, e.kind, e.cents, e.occurred_on, e.competence_on, e.account_id, a.name as account_name,
           a.kind as account_kind, c.name as category_name, x.name as center_name, e.counterparty, e.description,
           e.case_id, k.number as case_number, e.transfer_id, e.by_one, e.file_id is not null as has_file,
           e.apart_at is not null as apart, a.kind = 'custody' as in_custody, e.cancelled_reason,
           p.display_name as created_by_name, e.statement_line_id as line_id, e.created_at
    from fin.entries e
    join fin.accounts a on a.id = e.account_id
    left join fin.categories c on c.id = e.category_id
    left join fin.cost_centers x on x.id = e.cost_center_id
    left join cases.cases k on k.id = e.case_id
    left join core.profiles p on p.id = e.created_by
    cross join q
    where e.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and case coalesce(p_view, 'todos')
        when 'cancelados' then e.cancelled_at is not null
        when 'receitas' then e.cancelled_at is null and e.kind = 'income'
        when 'despesas' then e.cancelled_at is null and e.kind = 'expense'
        when 'cliente' then e.cancelled_at is null and e.kind = 'client_money'
        when 'separar' then e.cancelled_at is null and e.kind = 'client_money' and e.cents > 0
                            and e.apart_at is null and a.kind <> 'custody'
        when 'socios' then e.cancelled_at is null and e.kind = 'partner'
        when 'transferencias' then e.cancelled_at is null and e.kind = 'transfer'
        when 'automaticos' then e.cancelled_at is null and e.by_one
        else e.cancelled_at is null
      end
      and (q.text is null
           or e.counterparty ilike '%' || q.text || '%'
           or e.description ilike '%' || q.text || '%'
           or c.name ilike '%' || q.text || '%'
           or (q.digits is not null and k.number::text = q.digits))
  )
  select r.id, r.kind, r.cents, r.occurred_on::text, r.competence_on::text, r.account_id, r.account_name, r.account_kind,
         r.category_name, r.center_name, r.counterparty, r.description, r.case_id, r.case_number, r.transfer_id,
         r.by_one, r.has_file, r.apart, r.in_custody, r.cancelled_reason, r.created_by_name, r.line_id,
         count(*) over ()
  from rows r
  order by r.occurred_on desc, r.created_at desc, r.id
  limit greatest(least(coalesce(p_size, 100), 200), 1)
  offset greatest(coalesce(p_page, 1) - 1, 0) * greatest(least(coalesce(p_size, 100), 200), 1)
$$;
