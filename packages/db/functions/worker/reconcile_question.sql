-- The net of msg.question: none. A question is asked when the round is made, when what held the conversation ends and
-- when the client writes or answers; asking again on the net would write over a conversation the client moved on from.
create or replace function worker.reconcile_question() returns int
language sql stable security definer set search_path = ''
as $$
  select 0
$$;
