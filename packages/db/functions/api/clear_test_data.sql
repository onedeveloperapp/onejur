-- Who decides for a test firm erases its work to test again (parity ID-046, OP-043; D44): only in a firm the operator
-- marked as a test firm, at aal2, never in a support visit, the word "apagar" typed and checked here. The firm's row is
-- locked while every table declared as test data (ops.mark_sources.test_data) loses the firm's rows; the accounts, the
-- team, the configuration and the trail stay. On the record with the counts, never a row. Returns the counts.
drop function if exists api.clear_test_data(text);
create or replace function api.clear_test_data(p_word text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  s ops.mark_sources;
  v_n bigint;
  v_counts jsonb := '{}'::jsonb;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from core.firms f where f.id = v_firm for update;
  if not exists (select 1 from core.firm_entitlements e where e.org_id = v_firm and e.test_since is not null) then
    raise exception 'not_test_firm' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(p_word, ''))) <> 'apagar' then
    raise exception 'word_invalid' using errcode = '22023';
  end if;
  for s in select * from ops.mark_sources where test_data order by table_name loop
    execute format('delete from %s where %I = $1', s.table_name, s.firm_column) using v_firm;
    get diagnostics v_n = row_count;
    -- A table with nothing of the firm says nothing: the counts name only what there is.
    if v_n > 0 then
      v_counts := jsonb_set(v_counts, array[s.topic], to_jsonb(coalesce((v_counts ->> s.topic)::bigint, 0) + v_n));
    end if;
  end loop;
  perform private.record_audit('core.test_data_cleared', v_firm, 'firm', v_firm::text, jsonb_build_object('counts', v_counts));
  return v_counts;
end
$$;
