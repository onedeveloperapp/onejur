-- Joins the firm that invited the person (parity ID-015, ID-017; D3): the role and the function are the invitation's.
-- One transaction: the membership, the invitation accepted and its links closed, the event in the trail. Returns the
-- firm.
create or replace function api.accept_invitation(p_invitation uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  inv core.invitations;
begin
  inv := private.invitation_take(p_invitation, 'join');
  insert into core.memberships (org_id, user_id, role, firm_function)
  values (inv.org_id, auth.uid(), inv.role, inv.firm_function);
  update core.invitations set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  perform private.invitation_close(inv.id);
  perform set_config('app.firm', inv.org_id::text, true);
  perform private.record_audit('core.invitation_accepted', inv.org_id, 'invitation', inv.id::text,
    jsonb_build_object('role', inv.role, 'function', inv.firm_function));
  return inv.org_id;
end
$$;
