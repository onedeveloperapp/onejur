-- What the copies' process read of the project's metrics (ops.metrics_read; docs/PLANO.md 4.5; parity OP-052): the
-- swap in use, the memory still available, the connections against their limit and the clients waiting for the pool.
-- Each past its line (ref.settings health_swap_percent, health_memory_percent, health_connections_percent,
-- health_pool_waiting) counts an alert, which the tick tells the operators once per condition and hour. A reading the
-- metrics did not carry is left out. Answers what it found.
create or replace function worker.metrics_saved(p_read jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_knobs jsonb := private.knobs();
  v_swap numeric := (p_read ->> 'swap_used_percent')::numeric;
  v_memory numeric := (p_read ->> 'memory_available_percent')::numeric;
  v_connections numeric := (p_read ->> 'connections')::numeric;
  v_max numeric := (p_read ->> 'max_connections')::numeric;
  v_waiting numeric := (p_read ->> 'pool_waiting')::numeric;
  v_found jsonb := '{}'::jsonb;
begin
  if v_swap is not null and v_swap > coalesce((v_knobs ->> 'health_swap_percent')::numeric, 50) then
    perform private.alert_count('db_swap', 'banco', round(v_swap)::text);
    v_found := v_found || jsonb_build_object('db_swap', round(v_swap));
  end if;
  if v_memory is not null and v_memory < coalesce((v_knobs ->> 'health_memory_percent')::numeric, 10) then
    perform private.alert_count('db_memory', 'banco', round(v_memory)::text);
    v_found := v_found || jsonb_build_object('db_memory', round(v_memory));
  end if;
  if v_connections is not null and v_max > 0
     and v_connections * 100 / v_max > coalesce((v_knobs ->> 'health_connections_percent')::numeric, 80) then
    perform private.alert_count('db_connections', 'banco', v_connections::int || '/' || v_max::int);
    v_found := v_found || jsonb_build_object('db_connections', v_connections::int);
  end if;
  if v_waiting is not null and v_waiting > coalesce((v_knobs ->> 'health_pool_waiting')::numeric, 5) then
    perform private.alert_count('pool_waiting', 'pooler', v_waiting::int::text);
    v_found := v_found || jsonb_build_object('pool_waiting', v_waiting::int);
  end if;
  return v_found;
end
$$;
