-- The kinds of case of an area of the firm (parity TR-056: a goal of an area of the firm may name one): those of its
-- latest published script, by their key and name, the order of the script kept.
create or replace function private.gestao_area_types(p_area uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object('key', t.value ->> 'chave', 'name', t.value ->> 'nome') order by t.ordinality)
    from (select s.script from core.area_scripts s
          where s.area_id = p_area and s.status = 'published'
          order by s.version desc limit 1) latest,
         jsonb_array_elements(coalesce(latest.script -> 'tipos', '[]'::jsonb)) with ordinality t
    where jsonb_typeof(t.value) = 'object' and coalesce(t.value ->> 'chave', '') <> ''), '[]'::jsonb)
$$;
