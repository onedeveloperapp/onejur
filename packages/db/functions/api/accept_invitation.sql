-- Joins the firm that invited the person (parity ID-015, ID-017; D3): the role and the function are the invitation's.
-- One transaction: the membership, the person of the Time, the invitation accepted and its links closed, the event
-- in the trail. Counted under
-- the team's lock with the person already in, the people never pass the plan's seats. Returns the firm.
create or replace function api.accept_invitation(p_invitation uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  inv core.invitations;
  seats int;
begin
  inv := private.invitation_take(p_invitation, 'join');
  perform private.team_lock(inv.org_id);
  insert into core.memberships (org_id, user_id, role, firm_function)
  values (inv.org_id, auth.uid(), inv.role, inv.firm_function);
  -- The person of the Time (F11, TR-059): the one admitted under this address takes the account, or a row of its own.
  perform private.team_join(inv.org_id, auth.uid(), inv.firm_function);
  seats := private.seats_max(inv.org_id);
  if seats is not null and (select count(*) from core.memberships m where m.org_id = inv.org_id) > seats then
    raise exception 'seats_full' using errcode = '54000';
  end if;
  update core.invitations set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  perform private.invitation_close(inv.id);
  perform set_config('app.firm', inv.org_id::text, true);
  perform private.record_audit('core.invitation_accepted', inv.org_id, 'invitation', inv.id::text,
    jsonb_build_object('role', inv.role, 'function', inv.firm_function));
  perform private.usage_event('convite.aceito', inv.org_id);
  perform private.welcome(inv.org_id);
  return inv.org_id;
end
$$;
