-- The lines of a batch, a few a call (parity CA-086): each line of the spreadsheet the person confirmed, as the screen
-- read it. Nothing is opened yet; what a line holds is checked when its case is written (api.import_commit). Only
-- while the batch was not begun, never more lines than the batch said. Returns how many lines the batch holds.
create or replace function api.import_add(p_batch uuid, p_rows jsonb)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b ops.import_batches := private.import_batch_writer(p_batch);
  v_per int := coalesce(((select private.knobs()) -> 'import' ->> 'rows_per_call')::int, 200);
  v_have int;
begin
  if b.state <> 'received' then
    raise exception 'batch_not_open' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'rows_invalid' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > v_per then
    raise exception 'too_many' using errcode = '22023', detail = v_per::text;
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r
             where jsonb_typeof(r) <> 'object' or jsonb_typeof(r -> 'line') <> 'number'
                or (r ->> 'line')::numeric <> trunc((r ->> 'line')::numeric) or (r ->> 'line')::numeric < 1
                or (r ->> 'line')::numeric > 2000000 or octet_length(r::text) > 4000) then
    raise exception 'rows_invalid' using errcode = '22023';
  end if;
  insert into ops.import_rows (batch_id, org_id, line, data)
  select b.id, b.org_id, (r ->> 'line')::int, r - 'line'
  from jsonb_array_elements(p_rows) r
  on conflict (batch_id, line) do update set data = excluded.data;
  select count(*) into v_have from ops.import_rows r where r.batch_id = b.id;
  if v_have > b.rows_total then
    raise exception 'too_many' using errcode = '22023';
  end if;
  update ops.import_batches set updated_at = now() where id = b.id;
  return v_have;
end
$$;
