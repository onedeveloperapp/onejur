-- The client's link a command by token acts on (parity CA-063, CA-071): the token resolved once, the link live and
-- within its days. Declares the client as the actor of the transaction, so what the command records is the client's.
-- Raises link_closed for any token that opens nothing now, the same answer whatever the reason.
create or replace function private.client_link_open(p_token text) returns cases.client_link_state
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a record;
  s cases.client_link_state;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  select * into a from private.access_link_resolve(p_token) r where r.purpose = 'client' and r.subject_type = 'client_link';
  if a.id is null then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  select * into s from cases.client_link_state x
  where x.id::text = a.subject_id and x.org_id = a.org_id and x.ended_at is null and x.expires_at > now()
  for update;
  if not found then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  perform set_config('app.actor', 'client', true);
  return s;
end
$$;
