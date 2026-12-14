-- The runner took the court's code the lawyer typed: the batch runs again under the same number.
create or replace function worker.screen_batch_code_taken(p_batch uuid, p_claim int) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
begin
  update filing.batches set status = 'running', waiting_for = null, turn = 'platform', claimed_at = now()
  where id = p_batch and claims = p_claim and status = 'waiting' and waiting_for = 'code' returning * into b;
  if b.id is null then
    return false;
  end if;
  perform private.attention_close('filing.batch_waits', b.org_id, 'batch', b.id::text);
  return true;
end
$$;
