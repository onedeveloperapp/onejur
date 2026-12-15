-- A client's paper issued (FI-033, FI-063): its PDF measured and stored, the firm's document written with its public
-- code and the hash of its bytes (docs.issued_documents, kind recibo or prestacao), the paper pointing at it, nothing
-- waiting of it, on the case's timeline, in the trail and on OneJur's ledger (fin.receipt_issued,
-- fin.statement_issued). One document per paper, whatever the tries: only from asked and not issued. Answers issued, or
-- gone.
create or replace function worker.fin_paper_issued(p_paper uuid, p_file uuid, p_code text, p_title text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x fin.client_papers;
  f docs.files;
  v_doc uuid;
begin
  select * into x from fin.client_papers p where p.id = p_paper and p.status = 'owed' and p.requested_at is not null
  for update;
  if not found then
    return 'gone';
  end if;
  select * into f from docs.files z where z.id = p_file and z.org_id = x.org_id and z.state = 'stored';
  if not found or f.sha256 is null then
    raise exception 'file_not_stored' using errcode = '22023';
  end if;
  insert into docs.issued_documents (org_id, kind, title, version, code, file_id, sha256)
  values (x.org_id, x.kind, p_title, x.round, p_code, f.id, f.sha256)
  returning id into v_doc;
  update fin.client_papers set status = 'issued', issued_document_id = v_doc, issued_at = now(), error = null,
    attempts = attempts + 1
  where id = x.id;
  perform private.finance_paper_attention(x.id);
  perform private.record_audit('fin.paper_issued', x.org_id, 'client_paper', x.id::text,
    jsonb_build_object('kind', x.kind, 'document', v_doc, 'round', x.round));
  perform private.record_event('case', x.case_id::text, x.org_id, 'case.money_paper_issued',
    jsonb_build_object('paper', x.id, 'kind', x.kind, 'document', v_doc));
  perform private.record_work(case x.kind when 'recibo' then 'fin.receipt_issued' else 'fin.statement_issued' end,
    x.org_id, x.case_id, 'client_paper', x.id::text);
  return 'issued';
end
$$;
