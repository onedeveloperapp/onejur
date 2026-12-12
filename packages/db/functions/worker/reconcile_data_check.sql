-- The net of msg.data_check: none. The check begins when a document is accepted and goes on when the client answers;
-- beginning it again on the net would write over a conversation the client already moved on from.
create or replace function worker.reconcile_data_check() returns int
language sql stable security definer set search_path = ''
as $$
  select 0
$$;
