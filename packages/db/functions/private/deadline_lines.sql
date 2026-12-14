-- The lines a deadline keeps open for a person, as its state stands (parity TB-037, TB-038, TB-046): to confirm, to be
-- seen again, or past its day while still open (shown from the day after it). Called by every command and work that
-- moves a deadline, in its transaction. One brought from the previous system waits to be confirmed by the earlier of
-- its two days and says, while it waits, the deadline of its lawsuit it may repeat; a deadline that moves settles that
-- line of each brought one that may repeat it (TB-044).
create or replace function private.deadline_lines(p_deadline uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d lawsuits.deadlines;
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline;
  if not found then
    return;
  end if;
  if d.status = 'to_confirm' then
    perform private.attention_open('lawsuits.deadline_confirm', d.org_id, 'deadline', d.id::text, d.case_id, null,
      least(d.due_on, d.previous_due_on)::timestamptz);
  else
    perform private.attention_close('lawsuits.deadline_confirm', d.org_id, 'deadline', d.id::text);
  end if;
  if d.status = 'review' then
    perform private.attention_open('lawsuits.deadline_review', d.org_id, 'deadline', d.id::text, d.case_id, null, null,
      null, null, jsonb_build_object('code', d.review_reason));
  else
    perform private.attention_close('lawsuits.deadline_review', d.org_id, 'deadline', d.id::text);
  end if;
  if d.status = 'open' and d.confirmed_on is not null then
    perform private.attention_open('lawsuits.deadline_overdue', d.org_id, 'deadline', d.id::text, d.case_id, null,
      d.confirmed_on::timestamptz, null, private.brasilia_start(d.confirmed_on + 1));
  else
    perform private.attention_close('lawsuits.deadline_overdue', d.org_id, 'deadline', d.id::text);
  end if;
  if d.previous_due_on is not null then
    perform private.deadline_may_repeat_line(d.id);
  end if;
  perform private.deadline_may_repeat_line(x.id)
  from lawsuits.deadlines x
  where x.may_repeat = d.id and x.org_id = d.org_id;
end
$$;
