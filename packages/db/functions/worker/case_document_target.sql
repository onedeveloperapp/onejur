-- What OneJur's check of a document of a case reads (parity CA-040): the document while it is being checked, its file
-- (the state of its measure, where its bytes are), the kind and the name the case asks it by, whose it is and the
-- case's area. Never the firm's note nor another person's data. Null for a document that is gone or checked already.
create or replace function worker.case_document_target(p_doc uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', d.org_id,
    'case_id', d.case_id,
    'kind', d.kind,
    'need_name', n.name,
    'person_name', p.full_name,
    'area', ar.name,
    'address_months', coalesce(((select private.knobs()) ->> 'address_proof_months')::int, 3),
    'file_state', f.state,
    'file_rejected', f.rejected_reason,
    'bucket', f.bucket,
    'path', f.path,
    'mime', f.mime,
    'bytes', f.bytes,
    'sha256', f.sha256
  )
  from docs.case_documents d
  join docs.files f on f.id = d.file_id
  join cases.cases c on c.id = d.case_id
  left join cases.needs n on n.id = d.need_id
  left join cases.parties x on x.id = d.party_id
  left join core.people p on p.id = x.person_id
  left join core.firm_areas ar on ar.id = c.area_id
  where d.id = p_doc and d.state = 'checking'
$$;
