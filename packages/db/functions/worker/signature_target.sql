-- What docs.signature_open, docs.signature_sync and docs.signature_cancel act from (parity CA-049): the envelope, its
-- method and the connection whose token opens it, the provider's id once opened, the version of the paper it carries
-- (its stored PDF, its title and code), and its signers with the contacts the record holds now (never copied into the
-- envelope). Null for an envelope that does not exist.
create or replace function worker.signature_target(p_envelope uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id,
    'org_id', e.org_id,
    'case_id', e.case_id,
    'method', e.method,
    'connection_id', e.connection_id,
    'provider_id', e.provider_id,
    'state', e.state,
    'checked_at', e.checked_at,
    'provider_told_at', e.provider_told_at,
    'document', jsonb_build_object('title', d.title, 'code', d.code, 'version', d.version,
                                   'bucket', f.bucket, 'path', f.path, 'case_number', c.number),
    'signers', coalesce((
      select jsonb_agg(jsonb_build_object('party_id', s ->> 'party_id', 'name', s ->> 'name',
                         'email', pe.email, 'phone', pe.phone, 'sign_url', s ->> 'sign_url',
                         'signed_at', s ->> 'signed_at') order by n)
      from jsonb_array_elements(e.signers) with ordinality as t(s, n)
      left join cases.parties pa on pa.id = (s ->> 'party_id')::uuid
      left join core.people pe on pe.id = pa.person_id), '[]'::jsonb)
  )
  from docs.signature_envelopes e
  join docs.issued_documents d on d.id = e.document_id
  join docs.files f on f.id = d.file_id
  join cases.cases c on c.id = e.case_id
  where e.id = p_envelope
$$;
