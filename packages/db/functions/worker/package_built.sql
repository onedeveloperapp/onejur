-- A filing package built (parity TB-072): its files in order, with the part of a source each is; what the system
-- will not take said as problems; the lawsuit's fingerprint it was built for. Or why it could not be built. Its holds
-- are read next by the rule (filing.package_check). Only a package still being built. Returns the outcome.
create or replace function worker.package_built(p_package uuid, p_items jsonb, p_problems jsonb, p_built_for text,
  p_failure text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k filing.packages;
begin
  select * into k from filing.packages x where x.id = p_package and x.status = 'building' for update;
  if not found then
    return 'not_due';
  end if;
  if p_failure is not null then
    update filing.packages
    set status = 'failed', failure = case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'build_failed' end,
        updated_at = now()
    where id = k.id;
    perform private.attention_open('filing.package_problem', k.org_id, 'package', k.id::text, k.case_id);
    perform private.enqueue('cases.state', k.case_id::text, k.org_id);
    return 'failed';
  end if;
  insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, part, parts, file_id,
    bytes)
  select k.id, k.org_id, (n - 1)::smallint, x ->> 'kind', left(x ->> 'label', 120), left(x ->> 'name', 120),
         x ->> 'key', coalesce((x ->> 'part')::smallint, 1), coalesce((x ->> 'parts')::smallint, 1),
         (x ->> 'file_id')::uuid, coalesce((x ->> 'bytes')::bigint, 0)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (x, n)
  where exists (select 1 from docs.files f where f.id = (x ->> 'file_id')::uuid and f.org_id = k.org_id
                and f.state = 'stored');
  update filing.packages
  set status = 'built', built_for = p_built_for, problems = coalesce(p_problems, '[]'::jsonb), built_at = now(),
      updated_at = now()
  where id = k.id;
  perform private.record_work('filing.package_built', k.org_id, k.case_id, 'package', k.id::text);
  perform private.record_event('case', k.case_id::text, k.org_id, 'case.package_built',
    jsonb_build_object('files', jsonb_array_length(coalesce(p_items, '[]'::jsonb))));
  perform private.enqueue('filing.package_check', k.id::text, k.org_id);
  return 'built';
end
$$;
