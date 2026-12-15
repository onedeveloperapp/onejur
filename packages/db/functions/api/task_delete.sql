-- A task leaves the board (parity TR-030): by who wrote it or who decides for the firm, never OneJur's own work nor a
-- task another one still waits for. Its history stays on the trail. Returns whether it left.
create or replace function api.task_delete(p_task uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  t work.tasks;
begin
  select * into t from work.tasks x where x.id = p_task and x.org_id = firm for update;
  if not found then
    return false;
  end if;
  if t.by_one then
    raise exception 'one_moves' using errcode = '42501';
  end if;
  if t.created_by is distinct from auth.uid() and not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from work.tasks where id = t.id;
  perform private.task_attention(t.id);
  perform private.task_event(t.id, firm, 'task.deleted', '{}'::jsonb);
  perform private.record_audit('work.task_deleted', firm, 'task', t.id::text, jsonb_build_object('case', t.case_id));
  return true;
end
$$;
