-- The e-mail of an invitation (parity ID-017; docs/PLANO.md 4.5): reserved once per invitation, then sent by the
-- worker (ops.email_send), whose renderer makes the link of its own. The notice names only the invitation: the
-- address is read by the renderer from the invitation itself.
create or replace function private.invitation_notify(p_invitation uuid, p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_notice bigint;
begin
  v_notice := private.notice_reserve('core.invitation', p_org, 'email', 'invitation', p_invitation::text,
    p_invitation::text);
  if v_notice is not null then
    perform private.enqueue('ops.email_send', v_notice::text, p_org);
  end if;
end
$$;
