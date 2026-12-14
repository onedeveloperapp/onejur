-- A paper issued (parity CA-047, CA-058): its PDF measured and stored, the version written with its public code and
-- the hash of its bytes, the paper pointing at it, on the case's timeline and in the trail, and the case's state asked
-- again. Only while the paper is being issued and its file is stored; answers issued, or gone.
create or replace function worker.paper_issued(p_paper uuid, p_file uuid, p_code text, p_title text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x docs.case_papers;
  f docs.files;
  v_doc uuid;
  v_version int;
begin
  select * into x from docs.case_papers p where p.id = p_paper and p.state = 'issuing' for update;
  if not found then
    return 'gone';
  end if;
  select * into f from docs.files z where z.id = p_file and z.org_id = x.org_id and z.state = 'stored';
  if not found or f.sha256 is null then
    raise exception 'file_not_stored' using errcode = '22023';
  end if;
  select coalesce(d.version, 0) + 1 into v_version from docs.issued_documents d where d.id = x.document_id;
  insert into docs.issued_documents (org_id, kind, title, version, code, previous_id, file_id, sha256)
  values (x.org_id, x.kind, p_title, coalesce(v_version, 1), p_code, x.document_id, f.id, f.sha256)
  returning id into v_doc;
  update docs.case_papers set state = 'issued', document_id = v_doc, missing = null, problem = null,
    state_since = now()
  where id = x.id;
  perform private.record_audit('docs.paper_issued', x.org_id, 'case_paper', x.id::text,
    jsonb_build_object('kind', x.kind, 'model', x.model, 'document', v_doc, 'version', coalesce(v_version, 1)));
  perform private.record_event('case', x.case_id::text, x.org_id, 'case.paper_issued',
    jsonb_build_object('paper', x.id, 'kind', x.kind, 'document', v_doc));
  perform private.record_work('docs.papers_issued', x.org_id, x.case_id, 'case_paper', x.id::text);
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return 'issued';
end
$$;
