-- docs.model_import_expire is due at the instant a request is forgotten, for every request with no job of it (I).
create or replace function worker.reconcile_model_import_expire() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.model_import_expire', m.id::text, m.org_id, '{}'::jsonb, m.expires_at))::int
  from docs.model_imports m
  where not exists (select 1 from ops.jobs j where j.kind = 'docs.model_import_expire' and j.key = m.id::text)
$$;
