-- How many of the firm's open cases each cut of the control holds (parity TR-054, TR-055), for who reads the control
-- (a sócio, the controladoria, who manages the firm account) at aal2: the caller names each number with its cut
-- ({key: cut}); the cut of who is counted (api.gestao_tests_cut, TR-055) joins each, and the number's link gives /casos
-- the very same cut, both counted by private.gestao_cut_match, so a number opens a list of the size it says. Of an
-- area of the firm, or of all. What the court did is read once per case. Null for anybody else.
create or replace function api.gestao_control_counts(p_area uuid, p_tests boolean, p_cuts jsonb) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with tests as (select coalesce(api.gestao_tests_cut(p_tests), '{}'::jsonb) as cut),
  k as (
    select c.id, c.is_test, s.step, s.step_since, s.holder
    from cases.cases c
    left join cases.case_state s on s.case_id = c.id
    where c.org_id = private.firm() and c.stage not in ('closed', 'refused')
      and (p_area is null or c.area_id = p_area)
  ),
  court as (
    select l.case_id, true as in_court, max(m.moved_on) as moved_on,
           max(coalesce(greatest(m.moved_on, l.filed_on), (l.created_at at time zone 'America/Sao_Paulo')::date))
             as active_on,
           bool_or(not exists (select 1 from lawsuits.course_reads r
                               where r.lawsuit_id = l.id and r.last_ok_at is not null)) as never_read
    from lawsuits.lawsuits l
    join k on k.id = l.case_id
    left join lateral (
      select (max(mv.at) at time zone 'America/Sao_Paulo')::date as moved_on
      from lawsuits.movements mv where mv.lawsuit_id = l.id
    ) m on true
    where l.status = 'filed'
    group by l.case_id
  ),
  facts as (
    select k.*, co.in_court, co.moved_on, co.active_on, co.never_read
    from k left join court co on co.case_id = k.id
  )
  select case when not private.gestao_reads_control() or jsonb_typeof(p_cuts) is distinct from 'object' then null
    else coalesce((
      select jsonb_object_agg(cut.key, (
        select count(*)::int from facts x
        where private.gestao_cut_match(cut.value || (select t.cut from tests t), x.is_test, x.step, x.step_since,
                                       x.holder, x.in_court, x.moved_on, x.active_on, x.never_read)))
      from jsonb_each(p_cuts) cut
      where jsonb_typeof(cut.value) = 'object'), '{}'::jsonb) end
$$;
