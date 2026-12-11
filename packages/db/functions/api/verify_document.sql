-- Anybody checks a document OneJur issued by its code (parity CA-059): the firm that issued it, its kind, version and
-- day, whether it was withdrawn or replaced by a newer version, and the hash of its bytes, which the page compares
-- with the file the visitor holds without the file leaving their browser. Never its title nor its content nor whose
-- it is. Null for a code that names nothing. Called by the app's server role, never by a session.
drop function if exists api.verify_document(text);
create or replace function api.verify_document(p_code text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'firm', f.name,
    'kind', d.kind,
    'version', d.version,
    'issued_at', d.issued_at,
    'state', d.state,
    'revoked_at', d.revoked_at,
    'replaced_at', (select min(n.issued_at) from docs.issued_documents n where n.previous_id = d.id),
    'sha256', d.sha256)
  from docs.issued_documents d
  join core.firms f on f.id = d.org_id
  where p_code ~ '^[A-HJKMNP-Z2-9]{12}$' and d.code = p_code
$$;
