-- The first of the two trips of a run (docs/PLANO.md 4.7; parity IA-001, IA-008): answers, in one statement, what the
-- run may do. `started` with the run's id and the version's (the worker keeps versions in memory); `replayed` with the
-- answer of a run of the same firm, task, version and input that succeeded, so a new reservation never pays twice
-- (the stand-in's answer only while the operator keeps the firm's simulators on, the user, 2026-12-16):
-- a run of its own at no cost (replay_of), weighed like any answer against how the firm takes the task's decision
-- (approval names the row that waits for a person, shadow says the task only watches);
-- `refused` with a code (an unknown task, a lane the task does not allow, a person of another firm, no version in
-- force, the month's quota where a person waits: the domain passes the work to a person); `wait` with a code and an
-- instant (the provider down, the quota where nobody waits), which the job takes without spending an attempt.
-- A task's version is the general text in force, unless the work is of a module the firm has and the task is one the
-- module's version pins: then the version the module's version names, by the version the work was opened under (a
-- case's, from F3; withdrawn or none, the latest published), never a text written for the module that no published
-- version carries (parity IA-028).
drop function if exists worker.ai_reserve(uuid, text, text, text, text, bigint, uuid, text, text, uuid);
create or replace function worker.ai_reserve(
  p_org uuid,
  p_task text,
  p_input_hash text,
  p_lane text,
  p_module_key text default null,
  p_job_id bigint default null,
  p_case_id uuid default null,
  p_subject_type text default null,
  p_subject_id text default null,
  p_requested_by uuid default null,
  p_module_version uuid default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t ai.tasks;
  v ai.prompt_versions;
  v_done record;
  v_limits jsonb;
  v_quota bigint;
  v_used bigint;
  v_month date := date_trunc('month', private.brasilia_today())::date;
  v_run uuid;
  v_pinned uuid;
begin
  select * into t from ai.tasks where key = p_task and active;
  if t.key is null then
    return jsonb_build_object('kind', 'refused', 'code', 'task_unknown');
  end if;
  if not (p_lane = any (t.lanes)) then
    return jsonb_build_object('kind', 'refused', 'code', 'lane_not_allowed');
  end if;
  if not exists (select 1 from core.firms f where f.id = p_org) then
    return jsonb_build_object('kind', 'refused', 'code', 'firm_unknown');
  end if;
  if p_requested_by is not null and not exists (
    select 1 from core.memberships m where m.user_id = p_requested_by and m.org_id = p_org
  ) then
    return jsonb_build_object('kind', 'refused', 'code', 'requester_other_firm');
  end if;

  v_pinned := private.module_prompt(p_org, p_task, p_module_key, p_module_version);
  if v_pinned is not null then
    select * into v from ai.prompt_versions pv where pv.id = v_pinned;
  else
    select * into v from ai.prompt_versions pv where pv.task = p_task and pv.is_active and pv.module_key is null;
  end if;
  if v.id is null then
    return jsonb_build_object('kind', 'refused', 'code', 'version_missing');
  end if;

  select r.id, r.output, r.model into v_done
  from ai.runs r
  where r.org_id = p_org and r.task = p_task and r.version_id = v.id and r.input_hash = p_input_hash
    and r.status = 'succeeded' and r.output is not null
    and (r.model is distinct from 'fake' or private.firm_stand_ins(p_org))
  order by r.finished_at desc
  limit 1;
  if v_done.id is not null then
    insert into ai.runs (org_id, task, version_id, lane, job_id, case_id, subject_type, subject_id, requested_by,
                         input_hash, status, output, output_until, model, priced, finished_at, replay_of)
    values (p_org, p_task, v.id, p_lane, p_job_id, p_case_id, p_subject_type, p_subject_id, p_requested_by,
            p_input_hash, 'succeeded', v_done.output,
            now() + make_interval(days => coalesce((private.knobs() ->> 'ai_output_days')::int, 30)),
            v_done.model, true, now(), v_done.id)
    returning id into v_run;
    return jsonb_build_object('kind', 'replayed', 'run_id', v_run, 'replay_of', v_done.id, 'output', v_done.output,
      'approval', private.ai_wait(v_run), 'shadow', t.shadow);
  end if;

  if exists (select 1 from ai.provider_health h where h.provider = v.provider and h.down_since is not null) then
    return jsonb_build_object('kind', 'wait', 'code', 'provider_down', 'until', now() + interval '5 minutes');
  end if;

  -- The month's quota of the firm's plan (D7: the numbers are the owner's; with none, no ceiling).
  select e.limits into v_limits from core.firm_entitlements e where e.org_id = p_org;
  v_quota := nullif(v_limits ->> 'ia_cota_mes_micros', '')::bigint;
  if v_quota is not null then
    select coalesce(sum(s.cost_usd_micros), 0) into v_used
    from ai.spend_days s where s.org_id = p_org and s.day >= v_month;
    if v_used >= v_quota then
      case coalesce(v_limits ->> 'ia_no_limite', 'espera_e_pessoa')
        when 'segue' then
          null;
        when 'espera_e_pessoa' then
          -- The D7 recommendation: what a person waits on passes to a person; what nobody waits on waits.
          if p_lane in ('ai-interactive', 'request') then
            return jsonb_build_object('kind', 'refused', 'code', 'quota_reached');
          end if;
          return jsonb_build_object('kind', 'wait', 'code', 'quota_reached',
            'until', private.brasilia_start((v_month + interval '1 month')::date));
        else
          return jsonb_build_object('kind', 'wait', 'code', 'quota_reached',
            'until', private.brasilia_start((v_month + interval '1 month')::date));
      end case;
    end if;
  end if;

  insert into ai.runs (org_id, task, version_id, lane, job_id, case_id, subject_type, subject_id, requested_by, input_hash)
  values (p_org, p_task, v.id, p_lane, p_job_id, p_case_id, p_subject_type, p_subject_id, p_requested_by, p_input_hash)
  returning id into v_run;
  return jsonb_build_object('kind', 'started', 'run_id', v_run, 'version_id', v.id);
end
$$;
