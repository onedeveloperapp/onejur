-- Whether something of a conversation waits for the team now, in one rule (parity AT-053): a line of attention shown
-- now for its client's wait on the team's side, for OneJur's answer waiting for "Enviar", or for a meeting of it held
-- with nobody saying how the case goes on. What "Esperando você" lists and counts, as the bell does.
create or replace function private.team_owes(p_conversation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from ops.attention a
    where a.shows_from <= now()
      and ((a.kind in ('msg.waits_team', 'msg.draft_waits') and a.subject_type = 'conversation'
            and a.subject_id = p_conversation::text)
        or (a.kind = 'work.meeting_undecided' and a.subject_type = 'meeting'
            and a.subject_id in (select m.id::text from work.client_meetings m where m.conversation_id = p_conversation))))
$$;
