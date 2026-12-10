-- Invites an address to the firm (parity ID-017): who manages it (titular or admin) invites with a role and a
-- function; an admin only by the titular. Inviting an address again replaces its open invitation. The link comes back
-- at once, to copy, and the e-mail goes through the queue. At most invitations_per_day a day per firm; valid for
-- invitation_days (1 to 30). People and open invitations never pass the plan's seats (private.seats_max), counted under
-- the team's lock. Returns the invitation and its token, this once.
create or replace function api.invite(p_email text, p_role core.firm_role, p_function core.firm_function)
returns table (invitation_id uuid, token text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  address text := lower(btrim(coalesce(p_email, '')));
  knobs jsonb := private.knobs();
  days int := least(greatest(coalesce((knobs ->> 'invitation_days')::int, 7), 1), 30);
  per_day int := coalesce((knobs ->> 'invitations_per_day')::int, 30);
  previous uuid;
  inv uuid;
  seats int;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_role is null or p_role = 'owner' or p_function is null then
    raise exception 'role_invalid' using errcode = '22023';
  end if;
  if p_role = 'admin' and mine <> 'owner' then
    raise exception 'only_owner_invites_admin' using errcode = '42501';
  end if;
  if address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'email_invalid' using errcode = '22023';
  end if;
  perform private.team_lock(firm);
  if exists (
    select 1 from core.memberships m join auth.users u on u.id = m.user_id
    where m.org_id = firm and lower(u.email) = address
  ) then
    raise exception 'already_member' using errcode = '23505';
  end if;
  if (select count(*) from core.invitations i where i.org_id = firm and i.created_at > now() - interval '1 day') >= per_day then
    raise exception 'invitations_limit' using errcode = '54000';
  end if;
  seats := private.seats_max(firm);
  if seats is not null and (
    (select count(*) from core.memberships m where m.org_id = firm)
    + (select count(*) from core.invitations i
       where i.org_id = firm and i.kind = 'join' and i.accepted_at is null and i.revoked_at is null
         and i.expires_at > now() and i.email <> address)
  ) >= seats then
    raise exception 'seats_full' using errcode = '54000';
  end if;
  update core.invitations i set revoked_at = now(), revoked_by = auth.uid()
  where i.org_id = firm and i.kind = 'join' and i.email = address and i.accepted_at is null and i.revoked_at is null
  returning i.id into previous;
  if previous is not null then
    perform private.invitation_close(previous);
  end if;
  insert into core.invitations (org_id, kind, email, role, firm_function, invited_by, expires_at)
  values (firm, 'join', address, p_role, p_function, auth.uid(), now() + make_interval(days => days))
  returning id into inv;
  perform private.record_audit('core.invitation_sent', firm, 'invitation', inv::text,
    jsonb_build_object('role', p_role, 'function', p_function, 'replaced', previous));
  perform private.invitation_notify(inv, firm);
  return query select inv, private.invitation_link(inv);
end
$$;
