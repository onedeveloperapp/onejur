-- The predicate of cases.import_half (the hourly check of attention): each batch of an import left half done, its
-- lines added and not all written, or an undo not finished, for who began it, since it was begun.
create or replace function private.attention_import_half() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select b.org_id, 'import_batch', b.id::text, null::uuid, b.created_by, b.created_at, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from ops.import_batches b
  where b.state in ('applying', 'reverting')
     or (b.state = 'received' and b.rows_total > 0
         and (select count(*) from ops.import_rows r where r.batch_id = b.id) >= b.rows_total)
$$;
