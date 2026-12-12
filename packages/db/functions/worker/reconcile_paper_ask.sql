-- The net of msg.paper_ask: none. A document is asked when a link goes or a file arrives; asking again on the net would
-- write over a conversation the client already moved on from.
create or replace function worker.reconcile_paper_ask() returns int
language sql stable security definer set search_path = ''
as $$
  select 0
$$;
