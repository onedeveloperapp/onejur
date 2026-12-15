-- The team's load (parity TR-027, ?como=carga): for each person of the firm, their open tasks past their day, of the
-- week (today to six days ahead), after it or with no day, and in all; and the same for the tasks of nobody. OneJur's
-- own work is nobody's load. Null for anybody outside the firm.
create or replace function api.task_load() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.task_reader() as id),
  today as (select private.brasilia_today() as d),
  pending as (
    select t.owner_id, t.due_on from work.tasks t, firm
    where t.org_id = firm.id and t.done_at is null and not t.by_one
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.user_id, 'name', nullif(btrim(p.display_name), ''), 'function', m.firm_function,
        'late', (select count(*) from pending o, today where o.owner_id = m.user_id and o.due_on < today.d),
        'week', (select count(*) from pending o, today where o.owner_id = m.user_id and o.due_on between today.d and today.d + 6),
        'later', (select count(*) from pending o, today where o.owner_id = m.user_id
                    and (o.due_on is null or o.due_on > today.d + 6)),
        'total', (select count(*) from pending o where o.owner_id = m.user_id))
        order by lower(coalesce(p.display_name, '')), m.user_id)
      from core.memberships m join core.profiles p on p.id = m.user_id, firm
      where m.org_id = firm.id), '[]'::jsonb),
    'nobody', (select jsonb_build_object(
        'late', count(*) filter (where o.due_on < today.d),
        'week', count(*) filter (where o.due_on between today.d and today.d + 6),
        'later', count(*) filter (where o.due_on is null or o.due_on > today.d + 6),
        'total', count(*))
      from pending o, today where o.owner_id is null)
  ) end
$$;
