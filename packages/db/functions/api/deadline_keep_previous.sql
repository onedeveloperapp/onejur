-- Who looks after the deadlines confirms a deadline brought from the previous system on the day that system gave
-- (parity TB-044), with one click: that day is its own reason, kept as the previous system's beside OneJur's own count.
-- Returns the day confirmed.
create or replace function api.deadline_keep_previous(p_deadline uuid) returns date
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'controladoria']::core.firm_function[]);
  d lawsuits.deadlines;
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline and x.org_id = firm for update;
  if not found then
    raise exception 'deadline_not_found' using errcode = 'P0002';
  end if;
  if d.previous_due_on is null then
    raise exception 'deadline_not_brought' using errcode = '22023';
  end if;
  if d.status not in ('to_confirm', 'review') then
    raise exception 'deadline_not_confirmable' using errcode = '22023';
  end if;
  update lawsuits.deadlines
  set status = 'open', confirmed_on = d.previous_due_on, confirmed_by = auth.uid(), confirmed_at = now(),
      confirmed_alone = false, confirm_reason = null, review_reason = null, updated_at = now()
  where id = d.id;
  perform private.deadline_lines(d.id);
  perform private.record_audit('lawsuits.deadline_confirmed', firm, 'deadline', d.id::text,
    jsonb_build_object('day', d.previous_due_on, 'rule_day', d.due_on, 'previous', true));
  perform private.record_event('case', d.case_id::text, firm, 'case.deadline_confirmed',
    jsonb_build_object('day', d.previous_due_on, 'alone', false));
  return d.previous_due_on;
end
$$;
