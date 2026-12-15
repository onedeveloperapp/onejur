-- A person who works the deadlines says a confirmed deadline takes no POP (parity TR-034): the proposal leaves the
-- deadline's card, one answer per deadline. Returns whether it was answered now.
create or replace function api.pop_decline(p_deadline uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  d lawsuits.deadlines;
begin
  if coalesce(private.firm_function()::text, '') not in ('socio', 'advogado', 'controladoria') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into d from lawsuits.deadlines x where x.id = p_deadline and x.org_id = firm for update;
  if not found then
    raise exception 'deadline_not_found' using errcode = 'P0002';
  end if;
  insert into work.pop_runs (org_id, pop_id, trigger, status, case_id, deadline_id, applied_by)
  values (firm, null, 'deadline', 'declined', d.case_id, d.id, auth.uid())
  on conflict do nothing;
  if not found then
    return false;
  end if;
  perform private.record_audit('work.pop_declined', firm, 'deadline', d.id::text, '{}'::jsonb);
  return true;
end
$$;
