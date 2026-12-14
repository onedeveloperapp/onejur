-- The files of a lawsuit's filing package, to download whole (parity TB-072, TB-080): in their order and names, where
-- each is stored, for who works the firm's filings; also in a support visit, which only reads. Null for a package the
-- reader cannot see or with no file.
create or replace function api.package_files(p_package uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'case_number', (select c.number from cases.cases c where c.id = k.case_id),
    'files', jsonb_agg(jsonb_build_object('name', i.name, 'bucket', f.bucket, 'path', f.path) order by i.position))
  from filing.packages k
  join filing.package_items i on i.package_id = k.id
  join docs.files f on f.id = i.file_id and f.state = 'stored'
  where k.id = p_package and k.org_id = private.court_reader() and k.status = 'built'
  group by k.id, k.case_id
$$;
