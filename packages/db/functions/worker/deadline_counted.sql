-- Keeps the count of a deadline (parity TB-036 to TB-038, TB-042) and settles it as the firm lets: a new count waits
-- for who looks after the deadlines, or is confirmed by OneJur on the day the rule gave (deadline_confirm); a count
-- that changed under a deadline already confirmed never moves it: the deadline goes to be seen again, with why. A count
-- the rule refused is said, and asked again by a person. A deadline brought from the previous system is never
-- confirmed by OneJur alone, whatever the firm lets it do: who looks after the deadlines sees both days (TB-044).
-- Returns the outcome.
create or replace function worker.deadline_counted(p_deadline uuid, p_result jsonb, p_internal date, p_failure text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d lawsuits.deadlines;
  v_due date := (p_result ->> 'dueOn')::date;
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline for update;
  if not found or d.status in ('cancelled', 'done') then
    return 'not_due';
  end if;
  if p_failure is not null or v_due is null then
    update lawsuits.deadlines
    set count_failure = case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'count_failed' end,
        counted_at = now(), status = case when status = 'counting' then 'review' else status end,
        review_reason = case when status = 'counting' then 'count_failed' else review_reason end, updated_at = now()
    where id = d.id;
    perform private.deadline_lines(d.id);
    return 'failed';
  end if;
  update lawsuits.deadlines
  set due_on = v_due, internal_on = p_internal, rule = p_result ->> 'rule', count = p_result, counted_at = now(),
      count_failure = null, updated_at = now()
  where id = d.id;
  perform private.record_work('lawsuits.deadline_counted', d.org_id, d.case_id, 'deadline', d.id::text);
  if d.status in ('open', 'review', 'to_confirm') and d.confirmed_on is not null then
    if d.confirmed_on is distinct from v_due then
      update lawsuits.deadlines set status = 'review', review_reason = 'count_changed', updated_at = now()
      where id = d.id;
      perform private.deadline_lines(d.id);
      return 'review';
    end if;
    if d.status = 'review' and d.review_reason in ('count_changed', 'count_failed') then
      update lawsuits.deadlines set status = 'open', review_reason = null, updated_at = now() where id = d.id;
      perform private.deadline_lines(d.id);
    end if;
    return 'same';
  end if;
  if d.previous_due_on is null
     and (select m.mode from private.autonomy_mode(d.org_id, 'deadline_confirm') m) = 'auto' then
    update lawsuits.deadlines
    set status = 'open', confirmed_on = v_due, confirmed_at = now(), confirmed_by = null, confirmed_alone = true,
        review_reason = null, updated_at = now()
    where id = d.id;
    perform private.deadline_lines(d.id);
    perform private.record_work('lawsuits.deadline_confirmed', d.org_id, d.case_id, 'deadline', d.id::text);
    perform private.record_event('case', d.case_id::text, d.org_id, 'case.deadline_confirmed',
      jsonb_build_object('day', v_due, 'alone', true));
    return 'confirmed';
  end if;
  update lawsuits.deadlines set status = 'to_confirm', review_reason = null, updated_at = now() where id = d.id;
  perform private.deadline_lines(d.id);
  return 'to_confirm';
end
$$;
