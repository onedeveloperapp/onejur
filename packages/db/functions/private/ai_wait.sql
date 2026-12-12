-- Whether an answer that came back waits for a person (parity IA-014, IA-021), decided once, when its run closes or
-- a new reservation is answered by an earlier run: never for a task in shadow, which only watches, nor for the test
-- phone's (AT-038), which only shows; always where the
-- firm, the operator or the task's ceiling has a person decide; in the sampled share otherwise, by the content's key.
-- A wait is a row of ai.approvals for the functions the task names, the answer kept on the run while it waits, and a
-- line of attention for those functions; a newer answer about the same subject withdraws the older one, so a person
-- never decides what would have no effect. Returns the approval's id, or null when the answer takes effect.
create or replace function private.ai_wait(p_run uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ai.runs;
  t ai.tasks;
  m record;
  v_id uuid;
  v_old uuid;
begin
  select * into r from ai.runs where id = p_run;
  if r.id is null or r.status <> 'succeeded' or r.output is null then
    return null;
  end if;
  -- The attendant's test phone never waits for a person (parity AT-038): its answer only shows what would be said.
  if r.subject_type = 'attendant_test' then
    return null;
  end if;
  select * into t from ai.tasks where key = r.task;
  if t.shadow then
    return null;
  end if;
  select * into m from private.ai_task_mode(r.org_id, r.task);
  if m.mode is distinct from 'approval'
     and not (m.mode = 'sampled' and private.sample_hit(r.org_id::text || ':' || r.task || ':' || r.input_hash,
                                                        m.sample_percent)) then
    return null;
  end if;

  if r.subject_type is not null then
    for v_old in
      select a.id from ai.approvals a
      where a.org_id = r.org_id and a.task = r.task and a.subject_type = r.subject_type
        and a.subject_id = r.subject_id and a.status = 'pending'
      for update
    loop
      perform private.approval_withdraw(v_old, 'Substituída por uma resposta mais nova.');
    end loop;
  end if;

  insert into ai.approvals (org_id, run_id, task, decision, case_id, subject_type, subject_id, approver_functions)
  values (r.org_id, r.id, r.task, m.decision, r.case_id, r.subject_type, r.subject_id, t.approver_functions)
  returning id into v_id;
  update ai.runs set output_until = null where id = r.id;
  perform private.attention_open('ai.approval_waiting', r.org_id, 'approval', v_id::text, p_case => r.case_id,
    p_for_functions => t.approver_functions);
  return v_id;
end
$$;
