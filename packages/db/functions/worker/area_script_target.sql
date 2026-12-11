-- What the worker writes an area's script from, while a writing waits (parity ID-036): the area (its name, and what
-- it covers where OneJur knows it), the firm (its name and place, the states it works in, its hours), its approved
-- profile, the script before it (the draft, else the one in force) and the words asked. The firm's lawsuits of the
-- area join with the publications (F5). The papers the firm sent for it (core.area_script_papers), each with where its
-- bytes are, in the order sent. Null when no writing waits (another try finished it, or the area is gone or became a
-- module's).
create or replace function worker.area_script_target(p_area uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', a.org_id,
    'area_id', a.id,
    'asked_by', w.asked_by,
    'change', w.requested_change,
    'area', jsonb_strip_nulls(jsonb_build_object('nome', a.name, 'cobre', l.covers)),
    'firm', jsonb_strip_nulls(jsonb_build_object(
      'nome', f.name,
      'cidade', fp.city,
      'uf', fp.uf,
      'estados', to_jsonb(o.states),
      'horario_de', to_char(o.hours_from, 'HH24:MI'),
      'horario_ate', to_char(o.hours_to, 'HH24:MI'),
      'aos_sabados', o.saturdays)),
    'profile', (select p.profile from core.firm_personalities p where p.org_id = a.org_id and p.status = 'approved'),
    'current', (select jsonb_build_object('script', s.script, 'status', s.status, 'version', s.version)
                from core.area_scripts s
                where s.area_id = a.id and s.status in ('draft', 'published')
                order by (s.status = 'draft') desc, s.version desc
                limit 1),
    'papers', coalesce((select jsonb_agg(jsonb_build_object('file_id', f.id, 'name', f.name, 'mime', f.mime,
                          'bytes', f.bytes, 'bucket', f.bucket, 'path', f.path, 'state', f.state, 'sha256', f.sha256)
                          order by p.added_at, f.id)
                        from core.area_script_papers p join docs.files f on f.id = p.file_id
                        where p.area_id = a.id), '[]'::jsonb))
  from core.area_script_writings w
  join core.firm_areas a on a.id = w.area_id and a.removed_at is null
  join core.firms f on f.id = a.org_id
  left join ref.law_areas l on l.key = a.law_area
  left join core.firm_profile fp on fp.org_id = f.id
  left join core.firm_operation o on o.org_id = f.id
  where w.area_id = p_area and w.status = 'waiting' and l.module_key is null
$$;
