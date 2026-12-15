-- What the e-mail to the operators says of a contact (parity SP-002): the visitor's name, e-mail and message, read at
-- the send, never kept on the notice.
create or replace function worker.contact_notice_read(p_lead uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', l.name, 'email', l.email, 'message', l.message, 'created_at', l.created_at)
  from pub.leads l where l.id = p_lead
$$;
