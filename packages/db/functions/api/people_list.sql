-- The firm's people, a page at a time, for a person of the firm at aal2 (parity CA-092): by the stage of the funnel
-- kept on each person (every one, clients, leads, not qualified, contacts) and by a search over the name, the CPF and
-- the phone; by name. Each row with how many of their cases are open and closed, so the list says whether a client is
-- active or a former one, and whether the books say they owe a bill past its day ("Inadimplente", FI-082: written by
-- the books on core.people, never the value, and said only once the firm opened its books). `total` counts every row of
-- the filter.
drop function if exists api.people_list(text, text, int, int);
create or replace function api.people_list(p_view text, p_query text, p_page int, p_size int)
returns table (
  id uuid,
  full_name text,
  cpf text,
  phone text,
  funnel_stage text,
  open_cases int,
  closed_cases int,
  overdue boolean,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select m.org_id, private.finance_opened_on(m.org_id) is not null as books_open from core.memberships m
    where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
  ),
  q as (
    select nullif(btrim(coalesce(p_query, '')), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select p.id, p.full_name, p.cpf, p.phone, p.funnel_stage,
      (select count(distinct c.id)::int from cases.parties x join cases.cases c on c.id = x.case_id
       where x.person_id = p.id and c.stage not in ('closed', 'refused')) as open_cases,
      (select count(distinct c.id)::int from cases.parties x join cases.cases c on c.id = x.case_id
       where x.person_id = p.id and c.stage in ('closed', 'refused')) as closed_cases,
      me.books_open and p.overdue_since is not null as overdue
    from me
    join core.people p on p.org_id = me.org_id
    cross join q
    where (coalesce(p_view, 'todos') = 'todos' or p.funnel_stage = p_view)
      and (q.text is null
           or p.full_name ilike '%' || q.text || '%'
           or (q.digits is not null and char_length(q.digits) >= 3
               and (p.cpf like '%' || q.digits || '%' or p.phone like '%' || q.digits || '%')))
  )
  select r.*, count(*) over () from rows r
  order by r.full_name, r.id
  limit greatest(1, least(coalesce(p_size, 25), 100))
  offset (greatest(coalesce(p_page, 1), 1) - 1) * greatest(1, least(coalesce(p_size, 25), 100))
$$;
