-- The daily fold of the usage events (parity OP-035): the last three days of Brasília counted again from the raw
-- events, so a late event or a second run changes nothing but the count, and an older day keeps its summary after
-- its raw month leaves. Answers how many lines the summary holds for those days.
create or replace function worker.usage_rollup() returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_from date := private.brasilia_today() - 2;
  v_lines integer;
begin
  delete from analytics.usage_daily where day >= v_from;
  insert into analytics.usage_daily (day, kind, actor, module_key, is_test, source, count)
  select (e.at at time zone 'America/Sao_Paulo')::date, e.kind, e.actor, coalesce(e.module_key, ''), e.is_test,
    coalesce(e.source, ''), count(*)::int
  from analytics.usage_events e
  where e.at >= private.brasilia_start(v_from)
  group by 1, 2, 3, 4, 5, 6;
  get diagnostics v_lines = row_count;
  return v_lines;
end
$$;
