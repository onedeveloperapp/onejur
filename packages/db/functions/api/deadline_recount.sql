-- A person asks a deadline counted again (parity TB-038, TB-039): after a count that failed, or with the day the
-- lawyer was intimated in the court's own system, which the term runs from when it came first.
create or replace function api.deadline_recount(p_deadline uuid, p_portal_on date default null) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  d lawsuits.deadlines;
begin
  select * into d from lawsuits.deadlines x where x.id = p_deadline and x.org_id = firm for update;
  if not found then
    raise exception 'deadline_not_found' using errcode = 'P0002';
  end if;
  if d.status in ('cancelled', 'done') then
    raise exception 'deadline_closed' using errcode = '22023';
  end if;
  -- A deadline of the previous system has no term to count: it is confirmed on its own day (TB-044).
  if d.trigger = 'previous_system' then
    raise exception 'deadline_not_counted' using errcode = '22023';
  end if;
  if p_portal_on is not null and (d.trigger <> 'publication' or p_portal_on > private.brasilia_today()) then
    raise exception 'portal_day' using errcode = '22023';
  end if;
  update lawsuits.deadlines
  set portal_on = coalesce(p_portal_on, portal_on), count_failure = null,
      status = case when status = 'review' and confirmed_on is null then 'counting' else status end, updated_at = now()
  where id = d.id;
  perform private.enqueue('lawsuits.deadline_count', d.id::text, firm);
  perform private.record_audit('lawsuits.deadline_recount', firm, 'deadline', d.id::text,
    jsonb_build_object('portal_on', p_portal_on));
end
$$;
