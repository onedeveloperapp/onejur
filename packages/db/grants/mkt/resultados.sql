-- The Results by channel (docs/PLANO.md F12; MK-036 to MK-038): the page and the channels of a page of bills, read
-- through api by who reads the books; a cost's channel given or OneJur's proposals confirmed, through api, by who
-- enters in them; what OneJur reads of a cost, the proposal it keeps and the net, in the worker. No table is read
-- directly.
grant execute on function
  api.marketing_results(int, uuid),
  api.marketing_bill_channels(uuid[]),
  api.marketing_cost_channel_set(text, uuid, text),
  api.marketing_cost_channels_confirm(uuid[])
  to authenticated;
grant execute on function
  worker.cost_channel_target(text),
  worker.cost_channel_proposed(text, text, text, text, boolean),
  worker.reconcile_cost_channel_propose()
  to app_worker;
