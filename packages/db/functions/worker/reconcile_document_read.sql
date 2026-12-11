-- ai.document_read is due for every reading still waiting that has no job (E: the hourly net). A person waits for a
-- reading: one asked more than an hour ago is closed as lost instead, and the person asks again.
create or replace function worker.reconcile_document_read() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update ai.document_reads r set status = 'failed', code = 'lost', finished_at = now()
  where r.status = 'waiting' and r.requested_at < now() - interval '1 hour'
    and not exists (select 1 from ops.jobs j where j.kind = 'ai.document_read' and j.key = r.id::text);
  select count(private.enqueue('ai.document_read', r.id::text, r.org_id, '{}'::jsonb))::int into v
  from ai.document_reads r
  where r.status = 'waiting'
    and not exists (select 1 from ops.jobs j where j.kind = 'ai.document_read' and j.key = r.id::text);
  return v;
end
$$;
