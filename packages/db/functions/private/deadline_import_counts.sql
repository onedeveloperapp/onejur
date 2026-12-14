-- How the lines of a batch of the previous system's deadlines stand (parity TB-044): to the queue, already in it, past
-- in the previous system, refused. What the screen and the trail say of it, and what is counted to who brought it.
create or replace function private.deadline_import_counts(p_batch uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'lines', count(*),
    'queued', count(*) filter (where r.outcome = 'queued'),
    'already', count(*) filter (where r.outcome = 'already'),
    'past', count(*) filter (where r.outcome = 'past'),
    'refused', count(*) filter (where r.outcome = 'refused'))
  from ops.import_rows r
  where r.batch_id = p_batch
$$;
