-- The dumps whose object left the bucket outside: they stay listed, said removed, and are no longer offered.
create or replace function worker.backups_removed(p_ids bigint[]) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v int;
begin
  update ops.backup_runs r set removed_at = now() where r.id = any (p_ids) and r.removed_at is null;
  get diagnostics v = row_count;
  return v;
end
$$;
