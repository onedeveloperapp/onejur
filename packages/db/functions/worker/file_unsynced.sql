-- The copy of a file that left the firm is removed from outside: the row stays, said removed, for its keep.
create or replace function worker.file_unsynced(p_file uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  update ops.file_sync set removed_at = now() where file_id = p_file and removed_at is null
$$;
