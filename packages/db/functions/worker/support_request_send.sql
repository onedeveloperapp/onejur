-- A support request reaches the firm (core.support_request, keyed by the request): the line of attention for who
-- decides for the firm, and an e-mail to each person who manages the firm account or is a sócio, each reserved once
-- per request and person. A request already closed reaches no one. Answers how many e-mails it reserved.
create or replace function worker.support_request_send(p_request uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ops.support_requests;
  who uuid;
  notice bigint;
  sent int := 0;
begin
  select * into r from ops.support_requests x where x.id = p_request;
  if not found or r.closed_at is not null then
    return 0;
  end if;
  perform private.attention_open('core.support_request', r.org_id, 'firm', r.org_id::text, p_shows_from => r.requested_at);
  for who in
    select m.user_id from core.memberships m
    where m.org_id = r.org_id and (m.role in ('owner', 'admin') or m.firm_function = 'socio')
    order by m.user_id
  loop
    notice := private.notice_reserve('core.support_request', r.org_id, 'email', 'support_request', r.id::text,
      who::text);
    if notice is not null then
      perform private.enqueue('ops.email_send', notice::text, r.org_id);
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end
$$;
