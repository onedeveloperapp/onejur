-- The forensic calendars the operator owes (parity TB-A05, OP-044; docs/PLANO.md F6 and F9): each state court where a
-- firm that is not a test has a lawsuit in course (planned or filed), with the current year whose calendar nobody
-- checked against the court's own act and, from the month in ref.settings calendar_next_month (November when unset),
-- the next year too, so the year a court publishes in its last weeks is asked for before deadlines cross into it.
-- Until a year is checked, a deadline of that court is counted over weekends, the national holidays and the code's
-- suspension alone, and says it supposed so. Counts only, never a firm.
create or replace function private.calendars_owed() returns table (court text, year int, lawsuits int)
language sql stable security definer set search_path = ''
as $$
  with today as (
    select private.brasilia_today() as d
  ),
  years as (
    select extract(year from t.d)::int as year from today t
    union all
    select extract(year from t.d)::int + 1 from today t
    where extract(month from t.d)::int >= coalesce(((select private.knobs()) ->> 'calendar_next_month')::int, 11)
  ),
  courts as (
    select l.court, count(*)::int as lawsuits
    from lawsuits.lawsuits l
    left join core.firm_entitlements e on e.org_id = l.org_id
    where l.status <> 'closed' and e.test_since is null and l.court ~ '^TJ[A-Z]{2,3}$'
    group by l.court
  )
  select c.court, y.year, c.lawsuits
  from courts c
  cross join years y
  where not exists (select 1 from ref.calendar_years k
                    where k.court = c.court and k.year = y.year and k.checked_on is not null)
  order by c.court, y.year
$$;
