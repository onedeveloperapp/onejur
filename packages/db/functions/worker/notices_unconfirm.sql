-- A send left in 'sending' for too long is unconfirmed: it may have gone, so it is never sent again.
create or replace function worker.notices_unconfirm(p_after interval default interval '10 minutes') returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_count int;
begin
  update ops.outbound_notices set state = 'unconfirmed', params = params - 'to' where state = 'sending' and sending_at < now() - p_after;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;
