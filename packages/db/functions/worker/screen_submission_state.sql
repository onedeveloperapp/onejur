-- Where a filing of a batch stands, for its runner waiting on the lawyer's word, in the words the run of a batch reads
-- (robot/batch-run.ts): claimed (its runner's, confirmed or not yet held), confirming (held at the court's summary, no
-- word yet), sending, filed, unknown, or gone (let go); whether its lawyer confirmed it; and its batch's status.
create or replace function worker.screen_submission_state(p_submission uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'status', case when s.state = 'reserved' and s.held_at is not null and s.confirmed_at is null then 'confirming'
                   when s.state = 'reserved' then 'claimed'
                   when s.state in ('released', 'failed', 'refused', 'unavailable') then 'gone'
                   else s.state end,
    'confirmed', s.confirmed_at is not null,
    'batch', (select b.status from filing.batches b where b.id = s.batch_id))
  from filing.submissions s where s.id = p_submission
$$;
