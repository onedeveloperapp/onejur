-- The court the watch looks at now (parity TB-015): the state court looked at least recently, one per hour, and the day
-- to look at, the last business day before today.
create or replace function worker.djen_probe_target() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('court', c.acronym, 'day',
    (select d::date from generate_series(private.brasilia_today() - 1, private.brasilia_today() - 7, interval '-1 day') d
     where extract(isodow from d) < 6 limit 1))
  from ref.courts c
  where c.acronym ~ '^TJ[A-Z]{2,3}$'
  order by (select max(p.at) from ops.djen_probes p where p.court = c.acronym) nulls first, c.acronym
  limit 1
$$;
