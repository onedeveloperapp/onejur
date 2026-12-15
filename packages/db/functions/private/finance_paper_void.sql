-- A client's paper voided (FI-033, FI-063): its payment or its transfer was undone. The paper stays, void, and the
-- document it had issued is withdrawn, so its public code says so at /verificar; nothing waits of it any more. A part
-- passed on again owes a new round of its statement of account.
create or replace function private.finance_paper_void(p_paper uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x fin.client_papers;
begin
  update fin.client_papers set status = 'void', voided_at = now()
  where id = p_paper and status <> 'void'
  returning * into x;
  if not found then
    return;
  end if;
  update docs.issued_documents set state = 'revoked', revoked_at = now(), revoked_by = auth.uid(),
    revoke_reason = p_reason
  where id = x.issued_document_id and state = 'issued';
  perform private.attention_close(case x.kind when 'recibo' then 'fin.recibo_espera' else 'fin.prestacao_espera' end,
    x.org_id, 'client_paper', x.id::text);
  perform private.record_event('case', x.case_id::text, x.org_id, 'case.money_paper_voided',
    jsonb_build_object('paper', x.id, 'kind', x.kind, 'document', x.issued_document_id));
end
$$;
