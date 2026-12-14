-- Who looks after the deadlines confirms one (parity TB-037, TB-038): the day the rule counted, or another one with
-- why; a deadline to be seen again is answered the same way.
create or replace function api.deadline_confirm(p_deadline uuid, p_day date, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'controladoria']::core.firm_function[]);
  d lawsuits.deadlines;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline and x.org_id = firm for update;
  if not found then
    raise exception 'deadline_not_found' using errcode = 'P0002';
  end if;
  if d.status not in ('to_confirm', 'review', 'open') then
    raise exception 'deadline_not_confirmable' using errcode = '22023';
  end if;
  if p_day is null then
    raise exception 'deadline_day' using errcode = '22023';
  end if;
  if p_day is distinct from d.due_on and (v_reason is null or char_length(v_reason) not between 4 and 500) then
    raise exception 'confirm_reason' using errcode = '22023';
  end if;
  update lawsuits.deadlines
  set status = 'open', confirmed_on = p_day, confirmed_by = auth.uid(), confirmed_at = now(), confirmed_alone = false,
      confirm_reason = v_reason, review_reason = null, updated_at = now()
  where id = d.id;
  perform private.deadline_lines(d.id);
  perform private.record_audit('lawsuits.deadline_confirmed', firm, 'deadline', d.id::text,
    jsonb_build_object('day', p_day, 'rule_day', d.due_on));
  perform private.record_event('case', d.case_id::text, firm, 'case.deadline_confirmed',
    jsonb_build_object('day', p_day, 'alone', false));
end
$$;
