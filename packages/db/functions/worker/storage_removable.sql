-- Of the paths a removal names, those no row keeps (one reserved or stored): the bytes of a file on record are never
-- removed, whatever job asked.
create or replace function worker.storage_removable(p_bucket text, p_paths text[]) returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(p), '{}')
  from unnest(p_paths) as p
  where not exists (
    select 1 from docs.files f where f.bucket = p_bucket and f.path = p and f.state in ('reserved', 'stored')
  )
$$;
