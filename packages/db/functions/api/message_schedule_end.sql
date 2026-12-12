-- Its author calls off a message for later that still waits, or sets aside one that could not go out (parity
-- AT-050); the line of attention closes. Returns what it became.
create or replace function api.message_schedule_end(p_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s msg.scheduled_messages;
begin
  if auth.uid() is null or private.firm() is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  select * into s from msg.scheduled_messages x where x.id = p_id and x.org_id = private.firm() for update;
  if not found or s.author is distinct from auth.uid() then
    raise exception 'scheduled_not_found' using errcode = 'P0002';
  end if;
  if s.status = 'waiting' then
    update msg.scheduled_messages set status = 'cancelled', done_at = now() where id = s.id;
    perform private.record_audit('msg.message_schedule_cancelled', s.org_id, 'conversation', s.conversation_id::text,
      '{}'::jsonb);
    return 'cancelled';
  end if;
  if s.status = 'failed' then
    update msg.scheduled_messages set status = 'dismissed' where id = s.id;
    perform private.attention_close('msg.scheduled_failed', s.org_id, 'scheduled_message', s.id::text);
    return 'dismissed';
  end if;
  raise exception 'scheduled_done' using errcode = '22023';
end
$$;
