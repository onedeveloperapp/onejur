-- Who manages the team registers a person's exit (parity TR-063): the day and the reason, the firm's POPs of exit put
-- in motion from that day (private.pop_apply_on), an invitation still open to their address revoked, and OneJur ends
-- the account's access to the firm on that day by itself (work.end_access, at the start of the day in Brasília: at
-- once when the day is today or past). Never the titular's (they transfer the firm first), never one's own (they leave
-- in Perfil), a manager's only by the titular; offered only while no exit is registered. On the trail with the day and
-- the counts, never the reason. Answers how many POPs started and when the access ends (null with no account).
create or replace function api.team_exit(p_person uuid, p_on date, p_reason text)
returns table (pops integer, ends_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.team_guard();
  v work.team_people;
  m core.memberships;
  v_why text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  v_today date := private.brasilia_today();
  v_pops int := 0;
  v_ends timestamptz;
  v_invitation uuid;
begin
  perform private.team_lock(firm);
  v := private.team_person_resolve(firm, p_person);
  if v.left_on is not null then
    raise exception 'already_left' using errcode = '22023';
  end if;
  if p_on is null or p_on < v_today - 365 or p_on > v_today + 365 then
    raise exception 'left_on' using errcode = '22023';
  end if;
  if v_why is null or char_length(v_why) not between 3 and 300 or v_why ~ '[[:cntrl:]]' then
    raise exception 'reason' using errcode = '22023';
  end if;
  if v.user_id is not null then
    if v.user_id = auth.uid() then
      raise exception 'use_leave' using errcode = '22023';
    end if;
    select * into m from core.memberships x where x.org_id = firm and x.user_id = v.user_id;
    if m.role = 'owner' then
      raise exception 'owner_cannot_leave' using errcode = '42501';
    end if;
    if m.role = 'admin' and private.firm_role() <> 'owner' then
      raise exception 'only_owner_changes_managers' using errcode = '42501';
    end if;
  end if;
  update work.team_people
  set left_on = p_on, left_kind = 'registered', left_reason = v_why, left_by = auth.uid(), updated_at = now()
  where id = v.id;
  for v_invitation in
    update core.invitations i set revoked_at = now(), revoked_by = auth.uid()
    where i.org_id = firm and i.kind = 'join' and v.user_id is null and v.email is not null and i.email = v.email
      and i.accepted_at is null and i.revoked_at is null
    returning i.id
  loop
    perform private.invitation_close(v_invitation);
  end loop;
  v_pops := coalesce(private.pop_apply_on(firm, 'exit', 'team_person', v.id::text, p_on, null, v.id), 0);
  if v.user_id is not null and m.id is not null then
    v_ends := greatest(private.brasilia_start(p_on), now());
    perform private.enqueue('work.end_access', v.id::text, firm, '{}'::jsonb, private.brasilia_start(p_on));
  end if;
  perform private.record_audit('work.team_exit_registered', firm, 'team_person', v.id::text,
    jsonb_build_object('left_on', p_on, 'pops', v_pops, 'account', v.user_id is not null));
  return query select v_pops, v_ends;
end
$$;
