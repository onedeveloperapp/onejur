-- A person of the firm marks a task done, or opens it again (parity TR-030): done goes to the board's done column, open
-- again to its first column. Never OneJur's own task. Returns whether it is done.
create or replace function api.task_done(p_task uuid, p_done boolean) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  t work.tasks;
begin
  select * into t from work.tasks x where x.id = p_task and x.org_id = firm;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  perform api.task_move(t.id, private.task_column_of(firm, case when p_done then 'done' else 'todo' end), null);
  return (select x.done_at is not null from work.tasks x where x.id = t.id);
end
$$;
