-- Whether the person who reads reads the books themselves (level view, operate or configure): the restrictive
-- policy of every table of the books but the cases' costs, and the predicate of what waits in them (needs 'books').
create or replace function private.finance_reads() returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.finance_level() in ('view', 'operate', 'configure')
$$;
