-- docs.signature_cancel is due for every cancelled envelope the provider has and was not told of, with no job (E: the
-- hourly net).
create or replace function worker.reconcile_signature_cancel() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.signature_cancel', e.id::text, e.org_id, '{}'::jsonb))::int
  from docs.signature_envelopes e
  where e.state = 'cancelled' and e.provider_id is not null and e.provider_told_at is null
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.signature_cancel' and j.key = e.id::text)
$$;
