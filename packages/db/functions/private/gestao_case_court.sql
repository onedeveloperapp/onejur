-- What the court did in a case (parity TR-054, the court's numbers): whether a lawsuit of it is in court (filed), the
-- last day one of them moved, the last day anything happened in one of them (its last movement, else its filing), and
-- whether one of them was never read by any source. Days of Brasília. Read only when a cut of the control asks.
create or replace function private.gestao_case_court(p_case uuid)
returns table (in_court boolean, moved_on date, active_on date, never_read boolean)
language sql stable security definer set search_path = ''
as $$
  select count(*) > 0,
         max(m.moved_on),
         max(coalesce(greatest(m.moved_on, l.filed_on), (l.created_at at time zone 'America/Sao_Paulo')::date)),
         coalesce(bool_or(not exists (select 1 from lawsuits.course_reads r
                                      where r.lawsuit_id = l.id and r.last_ok_at is not null)), false)
  from lawsuits.lawsuits l
  left join lateral (
    select (max(mv.at) at time zone 'America/Sao_Paulo')::date as moved_on
    from lawsuits.movements mv where mv.lawsuit_id = l.id
  ) m on true
  where l.case_id = p_case and l.status = 'filed'
$$;
