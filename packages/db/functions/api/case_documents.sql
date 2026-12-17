-- The documents card of a case, in one read (parity CA-036, CA-037, CA-040), for a person of the firm at aal2: each
-- thing the case asks (of whom, essential or not, where it stands) with the documents that answered it, newest first,
-- each with what OneJur's check said and who decided, and who of the firm sent it when it did not come from the
-- client. The file's place goes with it, for the page to sign an address to open it. Empty for a case that is not of
-- the reader's firm.
drop function if exists api.case_documents(uuid);
create or replace function api.case_documents(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'party', n.party_id,
    'person', p.full_name,
    'key', n.key,
    'name', n.name,
    'kind', n.kind,
    'essential', n.essential,
    'state', n.state,
    'state_since', n.state_since,
    'reason', n.reason,
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'state', d.state,
        'source', d.source,
        'sent_by', case when d.source = 'firm' then sb.display_name end,
        'suggestion', d.suggestion,
        'hold', d.hold,
        'reason', d.reason,
        'identified', d.identified,
        'note', d.note,
        'name_on_document', d.name_on_document,
        'name_matches', d.name_matches,
        'failed_code', d.failed_code,
        'decided_how', d.decided_how,
        'decided_by', db.display_name,
        'decided_at', d.decided_at,
        'sent_at', coalesce(d.sent_at, d.created_at),
        'file', jsonb_build_object('name', f.name, 'mime', f.mime, 'bucket', f.bucket, 'path', f.path, 'state', f.state))
        order by d.created_at desc)
      from docs.case_documents d
      join docs.files f on f.id = d.file_id
      left join core.profiles db on db.id = d.decided_by
      left join core.profiles sb on sb.id = d.created_by
      where d.need_id = n.id and d.state <> 'sending'), '[]'::jsonb))
    order by n.essential desc, p.full_name nulls first, n.created_at, n.key), '[]'::jsonb)
  from cases.needs n
  join cases.cases c on c.id = n.case_id
  join core.memberships m on m.org_id = c.org_id and m.user_id = auth.uid()
  left join cases.parties x on x.id = n.party_id
  left join core.people p on p.id = x.person_id
  where n.case_id = p_case and c.org_id = private.firm() and private.aal_ok()
$$;
