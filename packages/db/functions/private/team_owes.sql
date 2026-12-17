-- Whether something of a conversation waits for the person who reads, in one rule (parity AT-053): what
-- private.team_owes_why says, and why, is not null. What "Esperando você" lists and counts, as the bell does
-- (api.my_attention): a conversation passed to a colleague waits for the colleague.
create or replace function private.team_owes(p_conversation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.team_owes_why(p_conversation) is not null
$$;
