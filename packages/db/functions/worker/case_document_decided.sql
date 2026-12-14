-- An answer of OneJur's check that waited for a person, decided where the AI's answers are decided (the task's
-- on_decided, docs.check_decided): approved, its decision acts on the document, if the document still waits; rejected
-- or returned, the document keeps waiting for a person on the case. Returns what it did.
create or replace function worker.case_document_decided(p_approval uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a ai.approvals;
  d docs.case_documents;
  v_outcome text;
begin
  select * into a from ai.approvals x where x.id = p_approval;
  if not found then
    return 'gone';
  end if;
  select * into d from docs.case_documents x where x.approval_id = a.id for update;
  if not found or d.state <> 'to_decide' then
    return 'nothing';
  end if;
  if a.status <> 'approved' or a.final_output ->> 'decisao' not in ('aceitar', 'recusar') then
    return 'waits';
  end if;
  if a.final_output ->> 'decisao' = 'recusar' and char_length(btrim(coalesce(a.final_output ->> 'motivo', ''))) < 3 then
    return 'waits';
  end if;
  v_outcome := private.case_document_apply(d.id, a.final_output ->> 'decisao' = 'aceitar', a.final_output ->> 'motivo',
    'person', a.decided_by);
  -- What OneJur checked and a person approved counts apart (TR-049).
  perform private.record_work('docs.document_checked', d.org_id, d.case_id, 'case_document', d.id::text, true);
  return v_outcome;
end
$$;
