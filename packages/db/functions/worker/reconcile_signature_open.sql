-- docs.signature_open is due for every envelope reserved that has no job (E: the hourly net).
create or replace function worker.reconcile_signature_open() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.signature_open', e.id::text, e.org_id, '{}'::jsonb))::int
  from docs.signature_envelopes e
  where e.state = 'reserved'
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.signature_open' and j.key = e.id::text)
$$;
