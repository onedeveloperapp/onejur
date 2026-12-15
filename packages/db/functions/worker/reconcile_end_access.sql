-- work.end_access is due for every registered exit whose day came, with the account still in the firm (not its
-- titular) and no job for it (I: at every tick).
create or replace function worker.reconcile_end_access() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('work.end_access', t.id::text, t.org_id, '{}'::jsonb, private.brasilia_start(t.left_on)))::int
  from work.team_people t
  where t.left_kind = 'registered' and t.access_ended_at is null and t.user_id is not null
    and private.brasilia_start(t.left_on) <= now()
    and exists (select 1 from core.memberships m where m.org_id = t.org_id and m.user_id = t.user_id and m.role <> 'owner')
    and not exists (select 1 from ops.jobs j where j.kind = 'work.end_access' and j.key = t.id::text)
$$;
