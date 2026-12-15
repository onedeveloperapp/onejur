-- The tasks done, on demand (parity TR-027: the done ones 50 at a time), the newest first, with how many there are.
create or replace function api.tasks_done(p_offset int) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.task_reader() as id),
  page as (
    select t.* from work.tasks t, firm
    where t.org_id = firm.id and t.done_at is not null
    order by t.done_at desc, t.id
    offset greatest(coalesce(p_offset, 0), 0) limit 51
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'total', (select count(*) from work.tasks t, firm where t.org_id = firm.id and t.done_at is not null),
    'more', (select count(*) > 50 from page),
    'items', coalesce((select jsonb_agg(private.task_card(x) order by x.done_at desc, x.id)
                       from (select * from page order by done_at desc, id limit 50) x), '[]'::jsonb)
  ) end
$$;
