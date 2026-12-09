-- docs.file_measure is due for every file the person finished that is still reserved; a dead measure waits for the
-- operator (its row stays), so only a subject with no job at all is enqueued again.
create or replace function worker.reconcile_file_measure() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('docs.file_measure', f.id::text, f.org_id))::int
  from docs.files f
  where f.state = 'reserved' and f.finished_at is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'docs.file_measure' and j.key = f.id::text)
$$;
