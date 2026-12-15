-- The line is in the bucket outside, under its object: the job that appended it ends with this, in its own transaction.
create or replace function worker.erasure_logged(p_id bigint, p_key text) returns void
language sql volatile security definer set search_path = ''
as $$
  update ops.erasure_lines set logged_at = now(), object_key = p_key where id = p_id and logged_at is null
$$;
