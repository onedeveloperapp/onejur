-- Whoever leaves the firm leaves their open tasks to nobody (parity TR-030, TR-038): each goes to who decides for the
-- firm's list of "sem responsável" with a line of its history, and nothing waits for the person who left. Skipped when
-- the firm or the person's account is going: their tasks go with it.
create or replace function private.tasks_member_left() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_task uuid;
begin
  if not exists (select 1 from core.firms f where f.id = old.org_id)
     or not exists (select 1 from core.profiles p where p.id = old.user_id) then
    return old;
  end if;
  for v_task in
    update work.tasks set owner_id = null, updated_at = now()
    where org_id = old.org_id and owner_id = old.user_id and done_at is null
    returning id
  loop
    perform private.record_event('task', v_task::text, old.org_id, 'task.owner_left', '{}'::jsonb);
    perform private.task_attention(v_task);
  end loop;
  return old;
end
$$;
