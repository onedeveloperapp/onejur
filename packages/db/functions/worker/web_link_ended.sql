-- A linking by QR that ended with no number (the user, 2026-12-15): expired (nobody read the QR in time) or failed (with
-- its code: OpenWA did not answer, the session failed). The QR goes; a session made for it alone is left for the net of
-- msg.web_unlink to end at OpenWA.
create or replace function worker.web_link_ended(p_link uuid, p_state text, p_code text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_state not in ('expired', 'failed') then
    raise exception 'state_invalid' using errcode = '22023';
  end if;
  update msg.web_links
  set state = p_state, qr = null, ended_at = now(), updated_at = now(),
      failure = left(regexp_replace(lower(coalesce(nullif(p_code, ''), p_state)), '[^a-z_]', '_', 'g'), 40)
  where id = p_link and ended_at is null;
end
$$;
