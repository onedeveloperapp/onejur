-- The send ended: sent, failed, skipped, or unconfirmed when the vendor says the key had come with another message
-- (the first may have gone), with the reason's code. An address kept on the notice, of somebody who has no account any
-- more, leaves it: it is there only until the send.
create or replace function worker.notice_done(p_id bigint, p_state text, p_reason text default null) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_state not in ('sent', 'failed', 'skipped', 'unconfirmed') then
    raise exception 'notice_state_invalid' using errcode = '22023';
  end if;
  update ops.outbound_notices
  set state = p_state, reason = p_reason, sent_at = case when p_state = 'sent' then now() end,
      params = params - 'to'
  where id = p_id and state in ('reserved', 'sending');
  return found;
end
$$;
