-- The requests for a model that wait for who asked (parity IA-055): with questions, ready to be saved, refused or
-- failed. The one fact private.model_import_told opens the line docs.model_import_waits by and closes it by, and the
-- hourly check reads, so they never disagree.
create or replace function private.attention_model_import() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select m.org_id, 'model_import', m.id::text, null::uuid, m.requested_by, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('status', m.status), null::core.firm_function[]
  from docs.model_imports m
  where m.status in ('asking', 'ready', 'refused', 'failed')
$$;
