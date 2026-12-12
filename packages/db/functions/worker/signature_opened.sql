-- An envelope the provider took (parity CA-049): its id there and each signer's address kept, open, on the case's
-- timeline, and the case's state asked again. Only from reserved: answers open, or gone.
create or replace function worker.signature_opened(p_envelope uuid, p_provider_id text, p_urls text[]) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
begin
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.state = 'reserved' for update;
  if not found then
    return 'gone';
  end if;
  if p_provider_id is null or btrim(p_provider_id) = '' then
    raise exception 'provider_id_missing' using errcode = '22023';
  end if;
  update docs.signature_envelopes set
    state = 'open', provider_id = p_provider_id, checked_at = now(), state_since = now(),
    signers = (select coalesce(jsonb_agg(s || jsonb_build_object('sign_url', p_urls[n]) order by n), '[]'::jsonb)
               from jsonb_array_elements(e.signers) with ordinality as t(s, n))
  where id = e.id;
  perform private.record_audit('docs.signature_opened', e.org_id, 'signature_envelope', e.id::text,
    jsonb_build_object('method', e.method, 'paper', e.paper_id));
  perform private.record_event('case', e.case_id::text, e.org_id, 'case.signature_sent',
    jsonb_build_object('envelope', e.id, 'paper', e.paper_id, 'method', e.method));
  perform private.enqueue('cases.state', e.case_id::text, e.org_id);
  -- The signers' links on the WhatsApp (AT-041), where their conversation allows.
  perform private.enqueue('msg.signature_link', e.case_id::text, e.org_id);
  return 'open';
end
$$;
