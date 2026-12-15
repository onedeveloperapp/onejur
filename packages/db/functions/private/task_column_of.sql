-- The firm's first column of a stage, or, short of one, the nearest stage along the way (todo, doing, review, done):
-- where OneJur puts its own work and where a task done goes.
create or replace function private.task_column_of(p_org uuid, p_stage text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select c.id from work.task_columns c
  where c.org_id = p_org
  order by (c.stage = p_stage) desc,
    abs(array_position(array['todo', 'doing', 'review', 'done'], c.stage)
        - coalesce(array_position(array['todo', 'doing', 'review', 'done'], p_stage), 1)),
    c.position, c.id
  limit 1
$$;
