-- Whether the worker's beat is older than the screens tolerate (ref.settings worker.late_after_seconds, 180 by
-- default): the line "o Onejuri está atrasado". A definer: the beat is no firm table.
create or replace function private.worker_late() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select max(b.at) from ops.worker_beats b where b.process = 'worker'),
    '-infinity'::timestamptz
  ) < now() - make_interval(secs => coalesce(((select private.knobs()) -> 'worker' ->> 'late_after_seconds')::int, 180))
$$;
