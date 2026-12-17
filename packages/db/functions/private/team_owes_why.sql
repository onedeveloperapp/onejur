-- What of a conversation waits for the person who reads, and why, in one rule (parity AT-053): a line of attention shown
-- now, for them or for nobody in particular (and their function), for its client's wait on the team's side (called),
-- for OneJur's answer waiting for "Enviar" (draft), or for a meeting of it held with nobody saying how the case goes on
-- (meeting); null when nothing waits for them. What "Esperando você" lists and counts, and what each row and the
-- conversation's head say (private.team_owes is whether this is not null). A conversation passed to a colleague waits
-- for the colleague.
create or replace function private.team_owes_why(p_conversation uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
           when bool_or(a.kind = 'msg.waits_team') then 'called'
           when bool_or(a.kind = 'work.meeting_undecided') then 'meeting'
           when bool_or(a.kind = 'msg.draft_waits') then 'draft'
         end
  from ops.attention a
  where a.shows_from <= now()
    and (a.for_user = auth.uid()
         or (a.for_user is null and (a.for_functions is null or private.firm_function() = any (a.for_functions))))
    and ((a.kind in ('msg.waits_team', 'msg.draft_waits') and a.subject_type = 'conversation'
          and a.subject_id = p_conversation::text)
      or (a.kind = 'work.meeting_undecided' and a.subject_type = 'meeting'
          and a.subject_id in (select m.id::text from work.client_meetings m where m.conversation_id = p_conversation)))
$$;
