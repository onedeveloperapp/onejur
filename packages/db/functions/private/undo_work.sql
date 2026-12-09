-- The command that undoes an act marks its record, so the count follows only the acts that stayed.
create or replace function private.undo_work(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update ops.work_ledger
  set undone_at = now()
  where id = p_id and undone_at is null and (auth.uid() is null or org_id = private.firm());
  return found;
end
$$;
