-- The client says they do not have a document the case asks that is not essential (parity CA-037, CA-071): the case
-- goes on without it. Only one still owed or refused; an essential one is never answered so.
drop function if exists api.link_not_have(text, uuid);
create or replace function api.link_not_have(p_token text, p_need uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  n cases.needs;
begin
  select * into n from cases.needs x
  where x.id = p_need and x.case_id = s.case_id and (x.party_id = s.party_id or x.party_id is null)
  for update;
  if not found then
    raise exception 'need_not_found' using errcode = 'P0002';
  end if;
  if n.essential then
    raise exception 'need_essential' using errcode = '22023';
  end if;
  if n.state = 'not_have' then
    return 'not_have';
  end if;
  if n.state not in ('owed', 'refused') then
    raise exception 'need_busy' using errcode = '22023';
  end if;
  update cases.needs set state = 'not_have', reason = null, state_since = now() where id = n.id;
  perform private.record_audit('cases.need_not_have', n.org_id, 'need', n.id::text, jsonb_build_object('kind', n.kind));
  perform private.enqueue('cases.state', n.case_id::text, n.org_id);
  return 'not_have';
end
$$;
