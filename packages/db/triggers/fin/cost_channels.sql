-- The channel of a cost of marketing is proposed as the cost is written (private.cost_channel_enqueue; MK-037), at the
-- end of the transaction that wrote it.
drop trigger if exists bills_cost_channel on fin.bills;
create constraint trigger bills_cost_channel after insert or update of category_id, counterparty, description
  on fin.bills deferrable initially deferred
  for each row execute function private.cost_channel_enqueue();
drop trigger if exists entries_cost_channel on fin.entries;
create constraint trigger entries_cost_channel after insert or update of category_id, counterparty, description
  on fin.entries deferrable initially deferred
  for each row execute function private.cost_channel_enqueue();
