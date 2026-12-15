-- The POPs an event puts in motion (parity TR-032, TR-035, TR-061, TR-063), the one door between the team's commands,
-- the case's opening and the tasks: the firm's POP in force whose trigger is p_trigger ('case_opened', 'admission',
-- 'exit'), once per subject, put in motion as a pending run whose tasks the worker dates by the rule tarefa-v1 from
-- p_day (work.pop_apply, in TypeScript, never here) and makes at once. Called in the caller's transaction; answers how
-- many POP runs it put in motion (0 when the firm has no such POP, or this subject already had it).
create or replace function private.pop_apply_on(
  p_org uuid,
  p_trigger text,
  p_subject_type text,
  p_subject_id text,
  p_day date,
  p_case uuid default null,
  p_team_person uuid default null
) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p work.pops;
  v_run uuid;
  v_count int := 0;
  v_day date := coalesce(p_day, private.brasilia_today());
begin
  if p_org is null or p_trigger not in ('case_opened', 'admission', 'exit') then
    return 0;
  end if;
  for p in
    select * from work.pops x
    where x.org_id = p_org and x.trigger = p_trigger and x.archived_at is null
    order by x.updated_at desc
  loop
    v_run := null;
    insert into work.pop_runs (org_id, pop_id, trigger, status, case_id, team_person_id, subject_type, subject_id,
                               event_on, starts_on, ends_on, by_one)
    values (p_org, p.id, p_trigger, 'pending', p_case, p_team_person, nullif(btrim(coalesce(p_subject_type, '')), ''),
            nullif(btrim(coalesce(p_subject_id, '')), ''), v_day, v_day, v_day, true)
    on conflict do nothing
    returning id into v_run;
    if v_run is not null then
      perform private.enqueue('work.pop_apply', v_run::text, p_org, '{}'::jsonb, now());
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end
$$;
