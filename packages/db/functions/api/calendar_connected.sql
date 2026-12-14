-- The firm's Google calendar connected (parity TB-055): the connection whose grant was sealed writes the calendar made
-- at Google; a lost one is brought back; the hearings ahead and of the last days are written to it.
create or replace function api.calendar_connected(p_connection uuid, p_calendar text, p_zone text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.calendar_manager();
begin
  if not exists (select 1 from core.connections c where c.id = p_connection and c.org_id = firm
                 and c.provider = 'google.calendar' and c.status = 'connected') then
    raise exception 'connection_not_found' using errcode = 'P0002';
  end if;
  if p_calendar is null or char_length(p_calendar) not between 3 and 300 then
    raise exception 'calendar_invalid' using errcode = '22023';
  end if;
  insert into core.firm_calendars as f (org_id, connection_id, calendar_id, time_zone, state, connected_by)
  values (firm, p_connection, p_calendar, coalesce(nullif(p_zone, ''), 'America/Sao_Paulo'), 'ok', auth.uid())
  on conflict (org_id) do update set connection_id = excluded.connection_id, calendar_id = excluded.calendar_id,
    time_zone = excluded.time_zone, state = 'ok', lost_at = null, lost_reason = null,
    connected_by = excluded.connected_by, connected_at = now();
  perform private.attention_close('core.calendar_lost', firm, 'firm', firm::text);
  perform private.record_audit('core.calendar_connected', firm, 'firm', firm::text, '{}'::jsonb);
  return (select count(private.enqueue('lawsuits.calendar_sync', h.id::text, firm))::int
          from lawsuits.hearings h
          where h.org_id = firm and h.starts_at > now() - interval '60 days');
end
$$;
