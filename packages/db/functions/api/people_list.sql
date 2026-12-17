-- The firm's people, a page at a time, for a person of the firm at aal2 (parity CA-092, MK-021): by a view of the list
-- (`private.people_view_ok`: the stage of the funnel kept on each person, those with a case under way or none, those
-- who do not want marketing, a client's state) and by a search over the name, the CPF and the phone; by name. Each row
-- with how many of their cases are open and closed, so the list says whether a client is active or a former one, and
-- whether the books say they owe a bill past its day ("Inadimplente", FI-082: written by the books on core.people,
-- never the value, and said only once the firm opened its books). A name matches word by word, in any order, accents
-- and case aside, as the case list's search. `total` counts every row of the filter; a page past the last one gives
-- the last one.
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
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits,
           string_to_array(nullif(private.plain_words(p_query), ''), ' ') as words
  ),
  found as (
    select p.id, p.full_name, p.cpf, p.phone, p.funnel_stage,
      (select count(distinct c.id)::int from cases.parties x join cases.cases c on c.id = x.case_id
       where x.person_id = p.id and c.stage not in ('closed', 'refused')) as open_cases,
      (select count(distinct c.id)::int from cases.parties x join cases.cases c on c.id = x.case_id
       where x.person_id = p.id and c.stage in ('closed', 'refused')) as closed_cases,
      me.books_open and p.overdue_since is not null as overdue,
      p.marketing_off_at is not null as marketing_off
    from me
    join core.people p on p.org_id = me.org_id
    cross join q
    where (q.text is null
           or (q.words is not null
               and not exists (select 1 from unnest(q.words) w where strpos(private.plain_words(p.full_name), w) = 0))
           or (q.digits is not null and char_length(q.digits) >= 3
               and (p.cpf like '%' || q.digits || '%' or p.phone like '%' || q.digits || '%')))
  ),
  rows as (
    select f.id, f.full_name, f.cpf, f.phone, f.funnel_stage, f.open_cases, f.closed_cases, f.overdue
    from found f
    where private.people_view_ok(p_view, f.funnel_stage, f.open_cases, f.overdue, f.marketing_off)
  ),
  n as (select count(*) as total from rows),
  page as (
    select greatest(1, least(coalesce(p_size, 25), 100)) as size,
           greatest(coalesce(p_page, 1), 1) - 1 as asked
  )
  select r.*, n.total from rows r cross join n
  order by r.full_name, r.id
  limit (select size from page)
  offset (select least(p.asked, greatest(((select total from n) - 1) / p.size, 0)) * p.size from page p)
$$;
