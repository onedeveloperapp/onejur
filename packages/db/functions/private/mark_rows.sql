-- The generated statement triggers of a table that moves a mark call this (docs/PLANO.md 4.2). From the statement's
-- transition table it writes the distinct firm, case and topic into ops.mark_log, and marks each firm dirty; only the
-- transaction that turned a firm from clean to dirty notifies "marcas", because a NOTIFY takes a global lock at commit
-- and would make every writing commit wait for the others. Inserting into the log locks no row another transaction
-- wants. A definer: whoever writes the table needs no grant on the marks. One dynamic statement per write, since each
-- is planned again (measure 8).
create or replace function private.mark_rows() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  src ops.mark_sources;
  rows_table text := case tg_op when 'DELETE' then 'old_rows' else 'new_rows' end;
  case_expr text;
begin
  select * into src from ops.mark_sources where table_name = tg_table_schema || '.' || tg_table_name;
  if src.state is distinct from 'marks' then
    return null;
  end if;
  case_expr := case when src.case_column is null then 'null::uuid' else format('r.%I', src.case_column) end;
  execute format(
    'with logged as (
       insert into ops.mark_log (org_id, case_id, topic, case_topic)
       select distinct r.%1$I, %2$s, $1, $2 from %3$I r where r.%1$I is not null
     ),
     flipped as (
       insert into ops.dirty_firms (org_id)
       select distinct r.%1$I from %3$I r where r.%1$I is not null
       on conflict (org_id) do nothing
       returning org_id
     )
     select pg_notify(''marcas'', org_id::text) from flipped',
    src.firm_column, case_expr, rows_table
  ) using src.topic, src.case_topic;
  return null;
end
$$;
