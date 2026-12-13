-- OneJur calls a person (parity AT-052): the open wait becomes the team's, or, with nothing unanswered, one opens now,
-- the team's, begun by the call.
create or replace function private.waits_called() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.waits_team_since is null or (tg_op = 'UPDATE' and old.waits_team_since is not null) then
    return null;
  end if;
  update msg.waits set owner = 'team'
  where conversation_id = new.conversation_id and ended_at is null and dropped_at is null;
  if not found then
    perform private.wait_open(new.conversation_id, new.waits_team_since, null, 'called', 'team');
  end if;
  return null;
end
$$;
