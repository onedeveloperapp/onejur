-- A person applies a POP (parity TR-034, TR-037): to a confirmed deadline (the one its act names, or another the firm
-- chose), by whoever works the deadlines (sócio, advogado, controladoria); or by hand, to a case or to nothing, by anyone
-- of the firm. The days come counted by the backend from the rule tarefa-v1 (p_days, one per step, with p_rule); the
-- database decides who each step is of. A deadline takes one answer: a POP applied, or none (api.pop_decline). Never
-- the POPs of the team, which their own events put in motion. Returns the run and how many tasks it made.
create or replace function api.pop_apply(p_pop uuid, p_case uuid, p_deadline uuid, p_days jsonb, p_rule text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  p work.pops;
  d lawsuits.deadlines;
  v_case uuid;
  v_run uuid;
  v_made int;
  v_starts date;
begin
  select * into p from work.pops x where x.id = p_pop and x.org_id = firm and x.archived_at is null;
  if not found then
    raise exception 'pop_not_found' using errcode = 'P0002';
  end if;
  if p.trigger in ('admission', 'exit') then
    raise exception 'pop_of_team' using errcode = '22023';
  end if;
  if coalesce(p_rule, '') !~ '^[a-z]+-v[0-9]+$' then
    raise exception 'rule' using errcode = '22023';
  end if;
  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) <> jsonb_array_length(p.steps)
     or exists (select 1 from jsonb_array_elements(p_days) x
                where jsonb_typeof(x) not in ('string', 'null')
                   or (jsonb_typeof(x) = 'string' and (x #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) then
    raise exception 'days' using errcode = '22023';
  end if;
  if p_deadline is not null then
    if coalesce(private.firm_function()::text, '') not in ('socio', 'advogado', 'controladoria') then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    select * into d from lawsuits.deadlines x where x.id = p_deadline and x.org_id = firm for update;
    if not found then
      raise exception 'deadline_not_found' using errcode = 'P0002';
    end if;
    if d.status <> 'open' or d.confirmed_on is null then
      raise exception 'deadline_not_confirmed' using errcode = '22023';
    end if;
    if exists (select 1 from work.pop_runs r where r.deadline_id = d.id) then
      raise exception 'already_answered' using errcode = '22023';
    end if;
    v_case := d.case_id;
    v_starts := coalesce((d.count ->> 'startsOn')::date, d.start_on);
  elsif p_case is not null then
    select c.id into v_case from cases.cases c where c.id = p_case and c.org_id = firm;
    if v_case is null then
      raise exception 'case_not_found' using errcode = 'P0002';
    end if;
  end if;
  insert into work.pop_runs (org_id, pop_id, trigger, status, case_id, deadline_id, event_on, starts_on, ends_on,
                             rule_version, applied_by, applied_at)
  values (firm, p.id, case when d.id is not null then 'deadline' else 'manual' end, 'applied', v_case, d.id,
          coalesce(d.confirmed_on, private.brasilia_today()), coalesce(v_starts, private.brasilia_today()),
          coalesce(d.confirmed_on, private.brasilia_today()), p_rule, auth.uid(), now())
  returning id into v_run;
  v_made := private.pop_make_tasks(v_run, p_days, auth.uid());
  if v_case is not null then
    perform private.record_event('case', v_case::text, firm, 'case.pop_applied',
      jsonb_build_object('pop', p.id, 'tasks', v_made));
  end if;
  perform private.record_audit('work.pop_applied', firm, 'pop_run', v_run::text,
    jsonb_build_object('pop', p.id, 'case', v_case, 'deadline', d.id, 'tasks', v_made));
  return jsonb_build_object('run', v_run, 'tasks', v_made);
end
$$;
