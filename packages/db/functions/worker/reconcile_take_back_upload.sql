-- docs.take_back_upload is due for every kept file whose take_back_at passed with no job for it (I: one probe of
-- files_take_back).
create or replace function worker.reconcile_take_back_upload() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.take_back_upload', f.id::text, f.org_id, '{}'::jsonb, f.take_back_at))::int
  from docs.files f
  where f.state = 'stored' and f.take_back_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.take_back_upload' and j.key = f.id::text)
$$;
