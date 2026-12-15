-- The clients' parts, a page at a time (FI-065), to who reads the books: by view (devidas: owed to the client;
-- atrasadas: owed past their day; retidas: held for a sócio or a minor's waiting for the judge; repassadas: passed on
-- by the firm or paid by the court straight to the client), optionally of one case; owed ones by their day, the others
-- newest first. Each row says the case, the client, what the court released and the path it took, the part and what
-- the firm kept, held and passes on, its day, who recorded it passed on (a person or OneJur), what was decided of it,
-- and its latest statement of account; `total` counts the filter's rows.
drop function if exists api.fin_shares(text, uuid, int, int);
create or replace function api.fin_shares(p_view text, p_case uuid, p_page int, p_size int)
returns table (
  id uuid,
  case_id uuid,
  case_number int,
  person_name text,
  minor boolean,
  path text,
  received_cents bigint,
  received_on text,
  gross_cents bigint,
  fees_cents bigint,
  costs_cents bigint,
  held_cents bigint,
  held jsonb,
  payable_cents bigint,
  status text,
  due_on text,
  paid_on text,
  paid_by_one boolean,
  hold_decision text,
  minor_order text,
  client_confirmed_at timestamptz,
  paper_id uuid,
  paper_status text,
  paper_requested boolean,
  paper_code text,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  with rows as (
    select s.*, r.path, r.received_cents, r.received_on, k.number as case_number, p.full_name as person_name
    from fin.shares s
    join fin.releases r on r.id = s.release_id
    join cases.cases k on k.id = s.case_id
    left join core.people p on p.id = s.person_id
    where s.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and (p_case is null or s.case_id = p_case)
      and case coalesce(p_view, 'devidas')
        when 'devidas' then s.status = 'owed'
        when 'atrasadas' then s.status = 'owed' and s.due_on < (now() at time zone 'America/Sao_Paulo')::date
        when 'retidas' then s.status in ('held', 'minor')
        when 'repassadas' then s.status in ('paid', 'direct')
        when 'todas' then true
        else false
      end
  )
  select x.id, x.case_id, x.case_number, x.person_name, x.minor, x.path, x.received_cents, x.received_on::text,
         x.gross_cents, x.fees_cents, x.costs_cents, x.held_cents, x.held, x.payable_cents, x.status, x.due_on::text,
         x.paid_on::text, x.paid_by_one, x.hold_decision, x.minor_order, x.client_confirmed_at,
         pp.id, pp.status, pp.requested_at is not null, d.code,
         count(*) over ()
  from rows x
  left join lateral (
    select c.* from fin.client_papers c where c.share_id = x.id order by c.round desc limit 1
  ) pp on true
  left join docs.issued_documents d on d.id = pp.issued_document_id
  order by case when x.status = 'owed' then x.due_on end nulls last, x.paid_on desc nulls last, x.received_on desc,
           x.id
  limit greatest(least(coalesce(p_size, 25), 100), 1)
  offset greatest(coalesce(p_page, 1) - 1, 0) * greatest(least(coalesce(p_size, 25), 100), 1)
$$;
