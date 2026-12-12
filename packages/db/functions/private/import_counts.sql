-- How the lines of a batch stand, by what each did: what a screen and the trail say of it.
create or replace function private.import_counts(p_batch uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'lines', count(*),
    'pending', count(*) filter (where r.outcome = 'pending'),
    'created', count(*) filter (where r.outcome = 'created'),
    'exists', count(*) filter (where r.outcome = 'exists'),
    'refused', count(*) filter (where r.outcome = 'refused'),
    'kept', count(*) filter (where r.outcome = 'kept'),
    'reverted', count(*) filter (where r.outcome = 'reverted'))
  from ops.import_rows r
  where r.batch_id = p_batch
$$;
