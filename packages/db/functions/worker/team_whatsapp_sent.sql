-- What OpenWA answered of a line of the bell sent to a person's WhatsApp (msg.team_whatsapp; the user, 2026-12-15):
-- sent, failed with its code, or unconfirmed (no answer: it may have gone, so it is never sent again).
create or replace function worker.team_whatsapp_sent(p_notice bigint, p_outcome text, p_code text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_outcome not in ('sent', 'failed', 'unconfirmed') then
    raise exception 'outcome_invalid' using errcode = '22023';
  end if;
  update ops.outbound_notices
  set state = p_outcome, sent_at = case when p_outcome = 'sent' then now() end,
      reason = case when p_outcome = 'failed' then left(coalesce(p_code, 'failed'), 63) end
  where id = p_notice and kind = 'msg.team_whatsapp' and state = 'sending';
end
$$;
