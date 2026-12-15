-- The Hoje's card "Tarefas de hoje" (parity TR-038): the person's open tasks of today, how many and the first five; and,
-- for who decides for the firm, how many open tasks are of nobody. The late ones are the attention's (group Atrasado).
-- Null for anybody outside the firm.
create or replace function api.my_tasks_today() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.task_reader() as id),
  today as (select private.brasilia_today() as d),
  mine as (
    select t.* from work.tasks t, firm, today
    where t.org_id = firm.id and t.owner_id = auth.uid() and t.done_at is null and t.due_on = today.d
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'count', (select count(*) from mine),
    'items', coalesce((select jsonb_agg(private.task_card(x) order by x.position, x.id)
                       from (select * from mine order by position, id limit 5) x), '[]'::jsonb),
    'nobody', case when private.decides() then (select count(*) from work.tasks t, firm
                                                where t.org_id = firm.id and t.done_at is null and not t.by_one
                                                  and t.owner_id is null) end
  ) end
$$;
