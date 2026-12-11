-- The papers card of a case, in one read (parity CA-047, CA-058), for a person of the firm at aal2: each paper the
-- case has (whose, which kind, where it stands, what the record lacks), with the version issued, its public code and
-- its file's place, for the page to sign an address to open it; and the newest request to sign that version (parity
-- CA-049): its method, where it stands, who signed when, its signed file and who asked or cancelled it. Empty for a
-- case that is not of the reader's firm.
drop function if exists api.case_papers(uuid);
create or replace function api.case_papers(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'kind', x.kind,
    'model', x.model,
    'state', x.state,
    'state_since', x.state_since,
    'missing', to_jsonb(x.missing),
    'problem', x.problem,
    'person', pe.full_name,
    'person_id', pe.id,
    'cancelled_by', cb.display_name,
    'cancel_reason', x.cancel_reason,
    'document', case when d.id is not null then jsonb_build_object(
      'id', d.id, 'code', d.code, 'version', d.version, 'issued_at', d.issued_at, 'state', d.state,
      'file', jsonb_build_object('name', f.name, 'bucket', f.bucket, 'path', f.path, 'state', f.state)) end,
    'envelope', (select jsonb_build_object(
        'id', e.id, 'method', e.method, 'state', e.state, 'state_since', e.state_since, 'problem', e.problem,
        'created_at', e.created_at, 'checked_at', e.checked_at, 'asked_by', ab.display_name,
        'cancelled_by', eb.display_name, 'cancel_reason', e.cancel_reason,
        'signers', (select coalesce(jsonb_agg(jsonb_build_object('name', s ->> 'name', 'signed_at', s ->> 'signed_at')
                                      order by n), '[]'::jsonb)
                    from jsonb_array_elements(e.signers) with ordinality as t(s, n)),
        'signed', case when sf.id is not null then jsonb_build_object(
          'name', sf.name, 'bucket', sf.bucket, 'path', sf.path, 'sha256', e.signed_sha256, 'at', e.signed_at) end)
      from docs.signature_envelopes e
      left join core.profiles ab on ab.id = e.asked_by
      left join core.profiles eb on eb.id = e.cancelled_by
      left join docs.files sf on sf.id = e.signed_file_id and sf.state = 'stored'
      where e.paper_id = x.id and e.document_id = x.document_id
      order by e.created_at desc limit 1))
    order by pe.full_name, x.created_at), '[]'::jsonb)
  from docs.case_papers x
  join cases.cases c on c.id = x.case_id
  join core.memberships m on m.org_id = c.org_id and m.user_id = auth.uid()
  join cases.parties pa on pa.id = x.party_id
  join core.people pe on pe.id = pa.person_id
  left join docs.issued_documents d on d.id = x.document_id
  left join docs.files f on f.id = d.file_id
  left join core.profiles cb on cb.id = x.cancelled_by
  where x.case_id = p_case and c.org_id = private.firm() and private.aal_ok()
$$;
