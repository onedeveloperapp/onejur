-- How an answer of a task is taken in a firm (parity IA-017, IA-021): by the decision the task takes, when the
-- catalog ties one to it (private.autonomy_mode); else by the operator's ceiling alone.
create or replace function private.ai_task_mode(
  p_org uuid,
  p_task text,
  out mode text,
  out sample_percent int,
  out decision text
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  t ai.tasks;
begin
  select d.key into decision from ai.autonomy_decisions d where d.task = p_task;
  if decision is not null then
    select m.mode, m.sample_percent into mode, sample_percent from private.autonomy_mode(p_org, decision) m;
    return;
  end if;
  select * into t from ai.tasks where key = p_task;
  mode := case t.ceiling when 'approval' then 'approval' when 'sampled' then 'sampled' else 'auto' end;
  sample_percent := case t.ceiling when 'approval' then 100 when 'sampled' then t.ceiling_percent else 0 end;
end
$$;
