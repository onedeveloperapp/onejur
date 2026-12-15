-- The board a firm starts with (parity TR-028): A fazer, Fazendo, Revisão and Feito, each of a stage, written once,
-- only while the firm has no column. Called by the command that founds a firm and by every command of the tasks, so a
-- firm of any path has its board.
create or replace function private.task_columns_seed(p_org uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into work.task_columns (org_id, name, position, stage)
  select p_org, c.name, c.position, c.stage
  from (values ('A fazer', 1, 'todo'), ('Fazendo', 2, 'doing'), ('Revisão', 3, 'review'), ('Feito', 4, 'done'))
    as c (name, position, stage)
  where p_org is not null and not exists (select 1 from work.task_columns t where t.org_id = p_org)
$$;
