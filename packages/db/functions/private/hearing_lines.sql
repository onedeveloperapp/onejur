-- What a hearing keeps open and asks for, as its state stands (parity TB-053, TB-054, TB-056): a scheduled one waits
-- for its result from two hours after it starts (shown then); a held or cancelled one waits for nothing. Every change
-- asks the client's notices again (msg.client_notice), writes the firm's Google calendar and moves the case's state.
create or replace function private.hearing_lines(p_hearing uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  h lawsuits.hearings;
begin
  select * into h from lawsuits.hearings x where x.id = p_hearing;
  if not found then
    return;
  end if;
  if h.status = 'scheduled' then
    perform private.attention_open('lawsuits.hearing_no_result', h.org_id, 'hearing', h.id::text, h.case_id,
      h.attendee_user, h.starts_at + interval '2 hours', null, h.starts_at + interval '2 hours');
  else
    perform private.attention_close('lawsuits.hearing_no_result', h.org_id, 'hearing', h.id::text);
  end if;
  -- The firm's Google calendar follows the hearing (TB-055).
  if exists (select 1 from core.firm_calendars f where f.org_id = h.org_id and f.state = 'ok') then
    perform private.enqueue('lawsuits.calendar_sync', h.id::text, h.org_id);
  end if;
  perform private.enqueue('msg.client_notice', h.case_id::text, h.org_id);
  perform private.enqueue('cases.state', h.case_id::text, h.org_id);
end
$$;
