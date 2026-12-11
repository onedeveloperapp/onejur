-- The months of the partitioned tables (ref.partitions), daily, by ops.partitions: every month from the current one
-- to months_ahead ahead exists (UTC), and a month whose end is older than the term of the table's class
-- (ops.retention_policies) leaves whole, the sweep recorded in ops.retention_runs. Creating or dropping a month locks
-- the table for an instant: the lock waits at most 3 s, and a run that could not have it is tried again. Answers what
-- it made and dropped.
create or replace function worker.partitions() returns jsonb
language plpgsql volatile security definer set search_path = '' set lock_timeout = '3s'
as $$
declare
  p ref.partitions;
  r record;
  v_schema text;
  v_table text;
  v_month timestamp;
  v_name text;
  v_created int := 0;
  v_dropped int := 0;
  v_keep interval;
  v_gone int;
begin
  for p in select * from ref.partitions order by table_name loop
    v_schema := split_part(p.table_name, '.', 1);
    v_table := split_part(p.table_name, '.', 2);
    v_month := date_trunc('month', now() at time zone 'UTC');
    while v_month <= date_trunc('month', now() at time zone 'UTC') + make_interval(months => p.months_ahead) loop
      v_name := v_table || '_' || to_char(v_month, 'YYYY_MM');
      if to_regclass(format('%I.%I', v_schema, v_name)) is null then
        execute format('create table %I.%I partition of %I.%I for values from (%L) to (%L)',
          v_schema, v_name, v_schema, v_table,
          v_month at time zone 'UTC', (v_month + interval '1 month') at time zone 'UTC');
        v_created := v_created + 1;
      end if;
      v_month := v_month + interval '1 month';
    end loop;
    select c.keep into v_keep from ops.retention_policies c where c.class = p.retention_class;
    if v_keep is not null then
      v_gone := 0;
      for r in
        select c.oid::regclass as part,
               substring(pg_get_expr(c.relpartbound, c.oid) from $b$TO \('([^']+)'\)$b$)::timestamptz as ends
        from pg_inherits i
        join pg_class c on c.oid = i.inhrelid
        where i.inhparent = to_regclass(p.table_name)
      loop
        if r.ends < now() - v_keep then
          execute format('drop table %s', r.part);
          v_gone := v_gone + 1;
        end if;
      end loop;
      insert into ops.retention_runs (class, before, erased) values (p.retention_class, now() - v_keep, v_gone);
      v_dropped := v_dropped + v_gone;
    end if;
  end loop;
  return jsonb_build_object('created', v_created, 'dropped', v_dropped);
end
$$;
