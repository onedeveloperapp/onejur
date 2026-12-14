-- The line a deadline brought from the previous system keeps open while it may repeat another of its lawsuit (parity
-- TB-044; app-ux, the firm's hard lines: a line that may repeat another is said, never dropped): open while it waits for
-- its confirmation and the other is open, for who looks after the deadlines; closed once either is settled.
create or replace function private.deadline_may_repeat_line(p_deadline uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d lawsuits.deadlines;
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline;
  if not found then
    return;
  end if;
  if d.may_repeat is not null and d.status in ('counting', 'to_confirm', 'review') and exists (
       select 1 from lawsuits.deadlines t
       where t.id = d.may_repeat and t.org_id = d.org_id and t.status in ('counting', 'to_confirm', 'open', 'review')) then
    perform private.attention_open('lawsuits.deadline_may_repeat', d.org_id, 'deadline', d.id::text, d.case_id, null,
      least(d.due_on, d.previous_due_on)::timestamptz, null, null, jsonb_build_object('twin', d.may_repeat));
  else
    perform private.attention_close('lawsuits.deadline_may_repeat', d.org_id, 'deadline', d.id::text);
  end if;
end
$$;
