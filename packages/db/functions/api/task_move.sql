-- A person of the firm moves a task to a column (parity TR-027, TR-029), before another task of it or at its end: a
-- column of the stage done closes the task, any other opens it again. OneJur's own task moves by itself only, and a task
-- that waits for another still open stays out of a done column. Returns the column's stage.
create or replace function api.task_move(p_task uuid, p_column uuid, p_before uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  t work.tasks;
  c work.task_columns;
  v_position double precision;
begin
  select * into t from work.tasks x where x.id = p_task and x.org_id = firm for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if t.by_one then
    raise exception 'one_moves' using errcode = '42501';
  end if;
  select * into c from work.task_columns x where x.id = p_column and x.org_id = firm;
  if not found then
    raise exception 'column' using errcode = '22023';
  end if;
  if c.stage = 'done' and t.waits_for is not null
     and exists (select 1 from work.tasks w where w.id = t.waits_for and w.done_at is null) then
    raise exception 'waits_for_open' using errcode = '22023';
  end if;
  if p_before is not null then
    select x.position - 0.5 into v_position from work.tasks x
    where x.id = p_before and x.org_id = firm and x.column_id = c.id;
  end if;
  v_position := coalesce(v_position,
    (select max(x.position) from work.tasks x where x.org_id = firm and x.column_id = c.id and x.id <> t.id) + 1,
    1);
  update work.tasks
  set column_id = c.id, position = v_position,
      done_at = case when c.stage = 'done' then coalesce(done_at, now()) end,
      done_by = case when c.stage = 'done' then coalesce(done_by, auth.uid()) end,
      updated_at = now()
  where id = t.id;
  if c.id is distinct from t.column_id then
    perform private.task_event(t.id, firm, case
      when c.stage = 'done' and t.done_at is null then 'task.done'
      when c.stage <> 'done' and t.done_at is not null then 'task.reopened'
      else 'task.moved' end, jsonb_build_object('column', c.id, 'stage', c.stage));
  end if;
  perform private.task_attention(t.id);
  perform private.record_audit('work.task_moved', firm, 'task', t.id::text, jsonb_build_object('stage', c.stage));
  return c.stage;
end
$$;
