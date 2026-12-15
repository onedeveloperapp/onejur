-- Where a receipt or a statement of account issued to the client is kept, for the client's link to hand it over by an
-- address signed for a minute (FI-064): only an issued paper of the link's person, or of a minor's part they answer
-- for, of the link's case. Null otherwise. Called by the app's server role with the link's token.
create or replace function api.link_paper_file(p_token text, p_paper uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  v_person uuid := (select x.person_id from cases.parties x where x.id = s.party_id);
  v jsonb;
begin
  select jsonb_build_object('bucket', f.bucket, 'path', f.path, 'name', f.name) into v
  from fin.client_papers x
  join docs.issued_documents d on d.id = x.issued_document_id and d.state = 'issued'
  join docs.files f on f.id = d.file_id and f.state = 'stored'
  where x.id = p_paper and x.case_id = s.case_id and x.status = 'issued'
    and (x.person_id = v_person
         or exists (select 1 from fin.shares sh join cases.parties g on g.guardian_of = sh.party_id
                    where sh.id = x.share_id and sh.minor and g.person_id = v_person));
  return v;
end
$$;
