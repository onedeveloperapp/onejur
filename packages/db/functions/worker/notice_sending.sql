-- The send begins: marked before the vendor is called, so a crash in between leaves 'sending', never a send nobody
-- recorded. A retry of the same job (p_again) may take a notice it left in 'sending' and send it again under the same
-- key, which the vendor keeps for a day and turns into the same send; past that day, or once unconfirmed, never.
-- Returns the notice, or nothing when it is not to be sent.
drop function if exists worker.notice_sending(bigint);
create or replace function worker.notice_sending(p_id bigint, p_again boolean default false)
returns setof ops.outbound_notices
language sql volatile security definer set search_path = ''
as $$
  update ops.outbound_notices
  set state = 'sending', sending_at = coalesce(sending_at, now())
  where id = p_id
    and (state = 'reserved' or (p_again and state = 'sending' and sending_at > now() - interval '23 hours'))
  returning *
$$;
