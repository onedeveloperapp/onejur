-- The ways to file and the batches (TB-087, TB-089): chosen, approved and stopped through api; the person's filing
-- profile (TB-110, TB-111) read by the setups and the settings.
grant execute on function api.set_firm_filing_ways(text[], boolean), api.set_my_filing_way(text, text, text, boolean),
  api.batch_approve(text, text, uuid[]), api.batch_stop(uuid), api.filing_queue(), api.filing_profile()
  to authenticated;
