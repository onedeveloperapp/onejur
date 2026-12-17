-- How many of the firm's people are in each view of the list (parity CA-092, MK-021): each card of the funnel says its
-- share of the total, and each view of the menu how many it holds, by the list's own rule (`private.people_view_ok`),
-- so every number opens a list of its size; for a person of the firm at aal2. Who is in default is counted only once
-- the firm opened its books (null before, and the view is not offered).
drop function if exists api.people_counts();
create or replace function api.people_counts()
returns table (
  todos bigint,
  client bigint,
  lead bigint,
  unqualified bigint,
  contact bigint,
  em_andamento bigint,
  sem_caso bigint,
  sem_marketing bigint,
  clientes_ativos bigint,
  inadimplentes bigint,
  ex_clientes bigint
)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select m.org_id, private.finance_opened_on(m.org_id) is not null as books_open from core.memberships m
    where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
  ),
  people as (
    select p.funnel_stage as stage,
      (select count(distinct c.id)::int from cases.parties x join cases.cases c on c.id = x.case_id
       where x.person_id = p.id and c.stage not in ('closed', 'refused')) as open,
      me.books_open and p.overdue_since is not null as overdue,
      p.marketing_off_at is not null as marketing_off
    from me
    join core.people p on p.org_id = me.org_id
  )
  select
    count(*) filter (where private.people_view_ok('todos', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('client', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('lead', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('unqualified', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('contact', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('em-andamento', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('sem-caso', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('sem-marketing', stage, open, overdue, marketing_off)),
    count(*) filter (where private.people_view_ok('clientes-ativos', stage, open, overdue, marketing_off)),
    case when (select books_open from me) then
      count(*) filter (where private.people_view_ok('inadimplentes', stage, open, overdue, marketing_off)) end,
    count(*) filter (where private.people_view_ok('ex-clientes', stage, open, overdue, marketing_off))
  from people
$$;
