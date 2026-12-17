-- The requests for a model of the firm (parity IA-055), for a person of the firm at aal2, newest first: the ones the
-- module chosen names (none chosen: the general ones), each with its state, what it asks in its last round, why it was
-- refused, failed or waits, and what the marking prepared (the paragraphs and the proposal, which the screen shows
-- change by change, the model and what still looks like the original case), and, while it is read or prepared, since
-- when it waits for the platform's AI (out of the air or not set up), which costs the request nothing: it goes on by
-- itself once the AI is back. The panel reads them while OneJur works.
create or replace function api.model_imports(p_module text default null) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'status', m.status, 'source', m.source, 'expected', m.expected, 'module_key', m.module_key,
      'created_at', m.created_at, 'updated_at', m.updated_at, 'expires_at', m.expires_at,
      'requested_by', (select p.display_name from core.profiles p where p.id = m.requested_by),
      'round', jsonb_array_length(m.rounds),
      'questions', case when m.status = 'asking' then m.rounds -> -1 -> 'questions' end,
      'refusal', m.refusal, 'failure', m.failure, 'held', m.held,
      -- Ready, the model to check; saved by OneJur by itself, what it changed, for the look the firm still gives it.
      'paragraphs', case when m.status in ('ready', 'saved') then m.paragraphs end,
      'proposal', case when m.status in ('ready', 'saved') then m.proposal end,
      'body', case when m.status = 'ready' then m.body end,
      'checks', case when m.status = 'ready' then m.checks end,
      'model_id', m.model_id,
      'model_name', (select x.name from docs.models x where x.id = m.model_id),
      -- Saved by OneJur by itself, with nobody's hand on it: the screen says it may err.
      'saved_alone', (select x.created_by is null from docs.models x where x.id = m.model_id),
      'platform_wait_since', case when m.status in ('reading', 'marking') then (
        select min(r.started_at) from ops.job_runs r
        where r.key = m.id::text and r.kind in ('docs.model_import_transcribe', 'docs.model_import_mark')
          and r.error_code in ('provider_down', 'provider_missing') and r.started_at >= m.updated_at
          and exists (select 1 from ops.jobs j
                      where j.key = r.key and j.kind = r.kind and j.state = 'queued'
                        and j.last_error_code in ('provider_down', 'provider_missing'))) end)
    order by m.created_at desc), '[]'::jsonb)
  from docs.model_imports m
  where m.org_id = private.firm() and auth.uid() is not null and private.aal_ok()
    and m.module_key is not distinct from (
      select fm.module_key from core.firm_modules fm where fm.org_id = m.org_id and fm.module_key = p_module)
$$;
