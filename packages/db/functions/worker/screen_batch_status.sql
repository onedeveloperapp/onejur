-- Where a batch stands, for its runner waiting on the lawyer: awaiting_code, awaiting_confirmation, running, done or
-- stopped; another runner's batch reads as taken.
create or replace function worker.screen_batch_status(p_batch uuid, p_claim int) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('batch_status', case
    when b.claims <> p_claim and b.status in ('running', 'waiting') then 'taken'
    when b.status = 'waiting' and b.waiting_for = 'code' then 'awaiting_code'
    when b.status = 'waiting' and b.waiting_for = 'confirmation' then 'awaiting_confirmation'
    else b.status end)
  from filing.batches b where b.id = p_batch
$$;
