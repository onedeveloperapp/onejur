-- How many rows of a firm's work a test would erase, by topic (parity ID-046): the tables declared as test data in
-- ops.mark_sources, counted by their firm column. Only counts, never the rows.
create or replace function private.test_data_counts(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s ops.mark_sources;
  v_n bigint;
  v_counts jsonb := '{}'::jsonb;
begin
  for s in select * from ops.mark_sources where test_data order by table_name loop
    execute format('select count(*) from %s where %I = $1', s.table_name, s.firm_column) into v_n using p_org;
    -- A table with nothing of the firm says nothing: the counts name only what there is.
    if v_n > 0 then
      v_counts := jsonb_set(v_counts, array[s.topic], to_jsonb(coalesce((v_counts ->> s.topic)::bigint, 0) + v_n));
    end if;
  end loop;
  return v_counts;
end
$$;
