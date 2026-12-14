-- What came of writing a hearing on the firm's Google calendar (parity TB-055): written, or taken out; or the calendar
-- stopped (its grant taken back, the calendar deleted at Google), which is said to who manages the firm and not tried
-- again until someone connects it again; or a passing failure, kept as a code.
create or replace function worker.calendar_synced(p_hearing uuid, p_outcome text, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  h lawsuits.hearings;
begin
  select * into h from lawsuits.hearings x where x.id = p_hearing;
  if not found then
    return 'gone';
  end if;
  if p_outcome = 'lost' then
    update core.firm_calendars
    set state = 'lost', lost_at = now(),
        lost_reason = case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'calendar_lost' end
    where org_id = h.org_id and state = 'ok';
    perform private.attention_open('core.calendar_lost', h.org_id, 'firm', h.org_id::text);
    update lawsuits.hearings set calendar_failure = 'calendar_lost' where id = h.id;
    return 'lost';
  end if;
  if p_failure is not null then
    update lawsuits.hearings
    set calendar_failure = case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'calendar_failed' end
    where id = h.id;
    return 'failed';
  end if;
  update lawsuits.hearings set calendar_synced_at = now(), calendar_failure = null where id = h.id;
  if p_outcome = 'created' then
    perform private.record_work('lawsuits.hearing_on_calendar', h.org_id, h.case_id, 'hearing', h.id::text);
  end if;
  return p_outcome;
end
$$;
