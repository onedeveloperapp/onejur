-- The browser of a person of the firm says the bytes of a client's document reached the upload address: the worker
-- measures them and OneJur checks the document as it checks the client's own (docs.check_document, which waits for the
-- measure). Only a document the firm is sending on a case of its own, at aal2, never in a support visit; a second call
-- answers the state it has. On the record and on the case's timeline as sent by the firm.
create or replace function api.case_upload_finish(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d docs.case_documents;
  f docs.files;
begin
  select * into d from docs.case_documents x
  where x.file_id = p_file and x.org_id = private.firm() and x.source = 'firm';
  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  perform private.account_case_writer(d.case_id);
  select * into d from docs.case_documents x where x.id = d.id for update;
  if d.state <> 'sending' then
    return d.state;
  end if;
  select * into f from docs.files x where x.id = d.file_id for update;
  if f.state = 'reserved' and f.reserved_until <= now() then
    raise exception 'reservation_expired' using errcode = '22023';
  end if;
  if f.state = 'reserved' then
    update docs.files set finished_at = coalesce(finished_at, now()) where id = f.id;
    perform private.enqueue('docs.file_measure', f.id::text, f.org_id, '{}'::jsonb, now());
  end if;
  update docs.case_documents set state = 'checking', sent_at = now() where id = d.id;
  perform private.need_sync(d.need_id);
  perform private.record_audit('docs.case_document_sent', d.org_id, 'case_document', d.id::text,
    jsonb_build_object('kind', d.kind, 'source', 'firm'));
  perform private.record_event('case', d.case_id::text, d.org_id, 'case.document_sent',
    jsonb_build_object('document', d.id, 'kind', d.kind, 'by', 'firm'));
  perform private.enqueue('docs.check_document', d.id::text, d.org_id, '{}'::jsonb, now());
  perform private.enqueue('cases.state', d.case_id::text, d.org_id);
  return 'checking';
end
$$;
