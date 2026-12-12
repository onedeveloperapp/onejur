-- Whether anyone touched a case an import opened since it opened it (parity CA-091: the undo removes only what nobody
-- touched): anything on its timeline but its import, a document, a paper, a client's link, another person in it, or a
-- change to the case itself.
create or replace function private.import_case_touched(p_case uuid, p_since timestamptz) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from ops.entity_events e
                 where e.entity_type = 'case' and e.entity_id = p_case::text and e.kind <> 'case.imported'
                   and e.at > p_since)
      or exists (select 1 from docs.case_documents d where d.case_id = p_case)
      or exists (select 1 from docs.case_papers p where p.case_id = p_case)
      or exists (select 1 from cases.client_link_state l where l.case_id = p_case)
      or (select count(*) from cases.parties x where x.case_id = p_case) > 1
      or exists (select 1 from cases.cases c where c.id = p_case and c.updated_at > p_since + interval '1 second')
$$;
