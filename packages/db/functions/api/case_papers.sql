-- The papers card of a case, in one read (parity CA-047, CA-058), for a person of the firm at aal2: each paper the
-- case has (whose, which kind, where it stands, what the record lacks), with the version issued, its public code and
-- its file's place, for the page to sign an address to open it. Empty for a case that is not of the reader's firm.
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
      'file', jsonb_build_object('name', f.name, 'bucket', f.bucket, 'path', f.path, 'state', f.state)) end)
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
