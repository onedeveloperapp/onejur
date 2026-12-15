-- An envelope signed by every signer (parity CA-049, CA-054): its signed PDF, measured and stored, kept with its hash,
-- the envelope signed, on the case's timeline and in the trail; and in the same transaction the case's advance and
-- its state asked, so the case takes its next step as the last signature arrives. Only from open, with the file
-- stored: answers signed, or gone.
create or replace function worker.signature_signed(p_envelope uuid, p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
  f docs.files;
begin
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.state = 'open' for update;
  if not found then
    return 'gone';
  end if;
  select * into f from docs.files z where z.id = p_file and z.org_id = e.org_id and z.state = 'stored';
  if not found or f.sha256 is null then
    raise exception 'file_not_stored' using errcode = '22023';
  end if;
  update docs.signature_envelopes set state = 'signed', signed_file_id = f.id, signed_sha256 = f.sha256,
    signed_at = now(), checked_at = now(), state_since = now()
  where id = e.id;
  perform private.record_audit('docs.paper_signed', e.org_id, 'signature_envelope', e.id::text,
    jsonb_build_object('method', e.method, 'paper', e.paper_id, 'file', f.id));
  perform private.record_event('case', e.case_id::text, e.org_id, 'case.paper_signed',
    jsonb_build_object('envelope', e.id, 'paper', e.paper_id, 'method', e.method));
  perform private.enqueue('cases.advance', e.case_id::text, e.org_id);
  perform private.enqueue('cases.state', e.case_id::text, e.org_id);
  -- The client signed the fee contract: the case's fees are the firm's terms in force, written as its bills (FI-043).
  if exists (select 1 from docs.case_papers p where p.id = e.paper_id and p.kind = 'fee_contract') then
    perform private.enqueue('fin.fees_on_contract', e.case_id::text, e.org_id);
  end if;
  return 'signed';
end
$$;
