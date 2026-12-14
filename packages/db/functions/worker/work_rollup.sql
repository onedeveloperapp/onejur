-- The month's summary of what OneJur did (docs/PLANO.md 4.5, ops.work_rollup; parity TR-049): the current and the
-- previous month of Brasília counted again from the ledger, so an act undone or recorded late changes only the count.
-- What OneJur did alone and stayed, what a person approved and a test firm's acts, each apart. Answers how many lines.
create or replace function worker.work_rollup() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_from date := (date_trunc('month', private.brasilia_today()::timestamp) - interval '1 month')::date;
  v_lines int;
begin
  delete from ops.work_months where month >= v_from;
  insert into ops.work_months (org_id, month, kind, acts, assisted, tests, minutes)
  select l.org_id, date_trunc('month', l.at at time zone 'America/Sao_Paulo')::date, l.kind,
         count(*) filter (where not l.is_test and not l.assisted)::int,
         count(*) filter (where not l.is_test and l.assisted)::int,
         count(*) filter (where l.is_test)::int,
         coalesce(sum(k.minutes) filter (where not l.is_test and not l.assisted), 0)
  from ops.work_ledger l
  join ref.work_kinds k on k.kind = l.kind and k.counts
  where l.at >= private.brasilia_start(v_from) and l.undone_at is null
  group by 1, 2, 3;
  get diagnostics v_lines = row_count;
  return v_lines;
end
$$;
