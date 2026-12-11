-- docs.check_document is due for every document being checked that has no job (E: the hourly net).
create or replace function worker.reconcile_case_document_check() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.check_document', d.id::text, d.org_id, '{}'::jsonb))::int
  from docs.case_documents d
  where d.state = 'checking'
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.check_document' and j.key = d.id::text)
$$;
