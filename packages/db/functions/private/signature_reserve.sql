-- An envelope reserved for the version a paper of a case is at (parity CA-049): by the firm's signature account, with
-- the paper's claimant as its signer as the record holds them, and docs.signature_open enqueued; claim, then send, so
-- a retried job never asks the same signature twice. p_by is the person who asked, null when OneJur sent it alone.
-- Raises paper_not_issued, paper_signed (its version is signed already), signature_live (one alive already) or
-- no_signature_account.
create or replace function private.signature_reserve(p_paper uuid, p_by uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x docs.case_papers;
  a record;
  v_signer jsonb;
  v_id uuid;
begin
  select * into x from docs.case_papers p where p.id = p_paper for update;
  if not found or x.state <> 'issued' or x.document_id is null then
    raise exception 'paper_not_issued' using errcode = '22023';
  end if;
  if exists (select 1 from docs.signature_envelopes e
             where e.paper_id = x.id and e.document_id = x.document_id and e.state = 'signed') then
    raise exception 'paper_signed' using errcode = '22023';
  end if;
  if exists (select 1 from docs.signature_envelopes e where e.paper_id = x.id and e.state in ('reserved', 'open')) then
    raise exception 'signature_live' using errcode = '22023';
  end if;
  select * into a from private.signature_account(x.org_id);
  if a.connection_id is null then
    raise exception 'no_signature_account' using errcode = '22023';
  end if;
  select jsonb_build_object('party_id', pa.id, 'name', pe.full_name,
                            'sign_url', null, 'signed_at', null)
    into v_signer
  from cases.parties pa join core.people pe on pe.id = pa.person_id
  where pa.id = x.party_id;
  insert into docs.signature_envelopes (org_id, case_id, paper_id, document_id, method, connection_id, signers, asked_by)
  values (x.org_id, x.case_id, x.id, x.document_id, a.method, a.connection_id, jsonb_build_array(v_signer), p_by)
  returning id into v_id;
  perform private.enqueue('docs.signature_open', v_id::text, x.org_id);
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return v_id;
end
$$;
