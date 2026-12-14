-- The ways to file and the batches (TB-087, TB-089): chosen, approved and stopped through api.
grant execute on function api.set_firm_filing_ways(text[]), api.set_my_filing_way(text, text, text),
  api.batch_approve(text, text, uuid[]), api.batch_stop(uuid), api.filing_queue() to authenticated;
