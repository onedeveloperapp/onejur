-- Whether a segment's filters are of the shape the rule reads and fit the firm's areas (parity MK-029): only the keys
-- it knows; the area, when there is one, an area of the firm in use; the kinds of case only in an area of the firm's
-- own; the origins of the one channel, the agency only in a module's area (elsewhere an agency counts as a referral,
-- MK-006); the ages 18 to 120, the least not above the most; the outcomes a lawsuit comes to; whether a case is going;
-- at most 50 cities, 27 states and 50 professions, each a short text. An empty list is no filter.
create or replace function private.segment_filters_ok(p_firm uuid, p_filters jsonb) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_area uuid;
  v_module boolean := false;
  v_min int;
  v_max int;
begin
  if jsonb_typeof(f) <> 'object' then
    return false;
  end if;
  if exists (select 1 from jsonb_object_keys(f) k
             where k not in ('area', 'case_types', 'origins', 'age_min', 'age_max', 'outcomes', 'active', 'cities',
                             'ufs', 'professions')) then
    return false;
  end if;
  if f ? 'area' and jsonb_typeof(f -> 'area') <> 'null' then
    if jsonb_typeof(f -> 'area') <> 'string'
       or (f ->> 'area') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return false;
    end if;
    v_area := (f ->> 'area')::uuid;
    select l.module_key is not null into v_module
    from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
    where a.id = v_area and a.org_id = p_firm and a.removed_at is null;
    if not found then
      return false;
    end if;
  end if;
  -- Each list: an array of at most its count of short texts.
  if exists (
    select 1 from (values ('case_types', 50, 80), ('origins', 7, 20), ('outcomes', 4, 20), ('cities', 50, 120),
                          ('ufs', 27, 2), ('professions', 50, 120)) l (key, most, longest)
    where f ? l.key and (
      jsonb_typeof(f -> l.key) <> 'array' or jsonb_array_length(f -> l.key) > l.most
      or exists (select 1 from jsonb_array_elements(f -> l.key) e
                 where jsonb_typeof(e) <> 'string' or char_length(btrim(e #>> '{}')) not between 1 and l.longest
                    or (e #>> '{}') ~ '[[:cntrl:]]'))) then
    return false;
  end if;
  if jsonb_array_length(coalesce(f -> 'case_types', '[]'::jsonb)) > 0
     and (v_area is null or not private.own_area(p_firm, v_area)) then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(f -> 'origins', '[]'::jsonb)) o
             where o not in ('returning_client', 'agency', 'ads', 'site', 'referral', 'organic', 'other')
                or (o = 'agency' and not v_module)) then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(f -> 'outcomes', '[]'::jsonb)) o
             where o not in ('procedente', 'parcial', 'improcedente', 'acordo')) then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(f -> 'ufs', '[]'::jsonb)) u where u !~ '^[A-Z]{2}$') then
    return false;
  end if;
  if f ? 'active' and jsonb_typeof(f -> 'active') not in ('boolean', 'null') then
    return false;
  end if;
  if f ? 'age_min' and jsonb_typeof(f -> 'age_min') <> 'null' then
    if jsonb_typeof(f -> 'age_min') <> 'number' or (f ->> 'age_min') !~ '^[0-9]{1,3}$' then
      return false;
    end if;
    v_min := (f ->> 'age_min')::int;
  end if;
  if f ? 'age_max' and jsonb_typeof(f -> 'age_max') <> 'null' then
    if jsonb_typeof(f -> 'age_max') <> 'number' or (f ->> 'age_max') !~ '^[0-9]{1,3}$' then
      return false;
    end if;
    v_max := (f ->> 'age_max')::int;
  end if;
  if (v_min is not null and v_min not between 18 and 120) or (v_max is not null and v_max not between 18 and 120)
     or (v_min is not null and v_max is not null and v_min > v_max) then
    return false;
  end if;
  return true;
end
$$;
