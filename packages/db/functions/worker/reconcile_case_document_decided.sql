-- docs.check_decided is due for every approval of a document's check that a person decided while the document still
-- waits, with no job (E: the hourly net).
create or replace function worker.reconcile_case_document_decided() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.check_decided', a.id::text, a.org_id, jsonb_build_object('approval', a.id)))::int
  from docs.case_documents d
  join ai.approvals a on a.id = d.approval_id
  where d.state = 'to_decide' and a.status = 'approved'
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.check_decided' and j.key = a.id::text)
$$;
