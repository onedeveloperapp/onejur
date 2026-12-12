-- A person of the firm begins the import of a portfolio (parity CA-086): a batch of how many lines will come, from
-- which system and file, kept for the days of the setting import while its cases are not opened (ops.import_expire).
-- Returns the batch.
create or replace function api.import_start(p_source text, p_file text, p_total int)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_max int := coalesce(((select private.knobs()) -> 'import' ->> 'max_rows')::int, 20000);
  v_days int := coalesce(((select private.knobs()) -> 'import' ->> 'days_kept')::int, 7);
  v_source text := nullif(left(btrim(coalesce(p_source, '')), 60), '');
  v_file text := nullif(left(btrim(coalesce(p_file, '')), 200), '');
  v_batch uuid;
  v_expires timestamptz := now() + make_interval(days => v_days);
begin
  perform private.import_batch_writer(null);
  if p_total is null or p_total < 1 then
    raise exception 'batch_empty' using errcode = '22023';
  end if;
  if p_total > v_max then
    raise exception 'batch_too_large' using errcode = '22023', detail = v_max::text;
  end if;
  insert into ops.import_batches (org_id, kind, source, file_name, rows_total, created_by, expires_at)
  values (v_firm, 'portfolio', v_source, v_file, p_total, auth.uid(), v_expires)
  returning id into v_batch;
  perform private.enqueue('ops.import_expire', v_batch::text, v_firm, '{}'::jsonb, v_expires);
  perform private.record_audit('cases.import_started', v_firm, 'import_batch', v_batch::text,
    jsonb_build_object('lines', p_total));
  return v_batch;
end
$$;
