-- Whether something of a conversation waits for the person who reads, in one rule (parity AT-053): a line of attention
-- shown now, for them or for nobody in particular (and their function), for its client's wait on the team's side, for
-- OneJur's answer waiting for "Enviar", or for a meeting of it held with nobody saying how the case goes on. What
-- "Esperando você" lists and counts, as the bell does (api.my_attention): a conversation passed to a colleague waits
-- for the colleague.
create or replace function private.team_owes(p_conversation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from ops.attention a
    where a.shows_from <= now()
      and (a.for_user = auth.uid()
           or (a.for_user is null and (a.for_functions is null or private.firm_function() = any (a.for_functions))))
      and ((a.kind in ('msg.waits_team', 'msg.draft_waits') and a.subject_type = 'conversation'
            and a.subject_id = p_conversation::text)
        or (a.kind = 'work.meeting_undecided' and a.subject_type = 'meeting'
            and a.subject_id in (select m.id::text from work.client_meetings m where m.conversation_id = p_conversation))))
$$;
