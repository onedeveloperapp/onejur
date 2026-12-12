-- The client sends an audio of what happened on the link (parity CA-073): its file and its account reserved, waiting
-- for the bytes. Returns where they go.
create or replace function api.link_account_reserve(p_token text, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, account_id uuid, bucket text, path text, reserved_until timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
begin
  return query select * from private.account_reserve(s.org_id, s.case_id, s.party_id, s.id, 'link', null, p_name,
                                                      p_mime, p_bytes);
end
$$;
