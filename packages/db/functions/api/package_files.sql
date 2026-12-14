-- The files of a lawsuit's filing package, to download whole (parity TB-072, TB-076, TB-080): in their order and names,
-- each followed by its attached signature (.p7s) where it was signed, where each is stored, for who works the firm's
-- filings; also in a support visit, which only reads. Null for a package the reader cannot see or with no file.
create or replace function api.package_files(p_package uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'case_number', (select c.number from cases.cases c where c.id = k.case_id),
    'files', jsonb_agg(x.file order by x.position, x.signed))
  from filing.packages k
  join lateral (
    select i.position, false as signed, jsonb_build_object('name', i.name, 'bucket', f.bucket, 'path', f.path) as file
    from filing.package_items i join docs.files f on f.id = i.file_id and f.state = 'stored'
    where i.package_id = k.id
    union all
    select i.position, true, jsonb_build_object('name', i.name || '.p7s', 'bucket', f.bucket, 'path', f.path)
    from filing.package_items i join docs.files f on f.id = i.signed_file_id and f.state = 'stored'
    where i.package_id = k.id
  ) x on true
  where k.id = p_package and k.org_id = private.court_reader() and k.status = 'built'
  group by k.id, k.case_id
$$;
