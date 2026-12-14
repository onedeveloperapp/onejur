-- The runner of a batch says it is still at work: its claim stays fresh. False when the batch is no longer its own.
create or replace function worker.screen_batch_keep(p_batch uuid, p_claim int) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update filing.batches set claimed_at = now()
  where id = p_batch and claims = p_claim and status in ('running', 'waiting');
  return found;
end
$$;
