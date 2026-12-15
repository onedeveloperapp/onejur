-- The candidates of an open vacancy nobody moved for hiring.stale_days (3) days, by vacancy, for each person who sees
-- the vacancy (parity TR-025, TR-073): who manages the firm, the partners and the vacancy's interviewers. A candidate
-- waits while they are on the board (not "não seguiu", not hired); since when is the last time a person moved them, or
-- when they arrived. One row per vacancy and person, its subject `<vacancy>:<person>`, with how many wait; with no
-- vacancy, every open one. The predicate of work.candidatos_parados and what the commands open and close by.
create or replace function private.candidates_waiting(p_vacancy uuid default null) returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  with knobs as (
    select greatest(coalesce(((select private.knobs()) -> 'hiring' ->> 'stale_days')::int, 3), 1) as days
  ),
  waiting as (
    select c.org_id, c.vacancy_id, count(*)::int as count, min(c.moved_at) as since
    from work.candidates c
    join work.vacancies v on v.id = c.vacancy_id and v.status = 'open'
    cross join knobs k
    where (p_vacancy is null or c.vacancy_id = p_vacancy)
      and c.not_followed_at is null and c.stage <> 'contratado'
      and c.moved_at < now() - make_interval(days => k.days)
    group by c.org_id, c.vacancy_id
  ),
  viewers as (
    select w.org_id, w.vacancy_id, w.count, w.since, m.user_id
    from waiting w
    join core.memberships m on m.org_id = w.org_id
    where m.role in ('owner', 'admin') or m.firm_function = 'socio'
       or exists (select 1 from work.vacancy_interviewers i where i.vacancy_id = w.vacancy_id and i.user_id = m.user_id)
  )
  select x.org_id, 'vacancy', x.vacancy_id::text || ':' || x.user_id::text, null::uuid, x.user_id,
         null::timestamptz, null::timestamptz, null::timestamptz,
         jsonb_build_object('vacancy', x.vacancy_id, 'count', x.count), null::core.firm_function[]
  from viewers x
$$;
