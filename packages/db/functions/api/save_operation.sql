-- Who manages the firm account says how the firm works and the areas it attends (parity ID-027, the step "Como
-- trabalha"; ONE's save_firm_operation of 0256 and 0361): where, when, how its clients arrive, how many a month, the
-- system it used before and whether OneJur keeps its books, each checked by the table's own rules, and the areas, each
-- one OneJur knows (by its key, or by a name that is one) or one the firm names. The area of a module the firm does not
-- have is not the firm's to take (it is left out), and the area of one it has stays whatever is said. An area not said
-- is taken out, keeping its row. The plan's areas_max holds the count. Saved whole or not at all; on the record with
-- the count, never the answers. The first time, OneJur starts writing the firm's profile, and once the profile is
-- approved, the first script of each own area added (a script owed an area taken out is owed no longer). Returns how
-- many areas the firm has.
create or replace function api.save_operation(p_operation jsonb, p_areas jsonb) returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  uid uuid := auth.uid();
  op jsonb := coalesce(p_operation, '{}'::jsonb);
  item jsonb;
  v_law text;
  v_name text;
  v_source text;
  kept uuid[] := '{}';
  found_id uuid;
  ceiling integer;
  total integer;
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(op) <> 'object' or p_areas is null or jsonb_typeof(p_areas) <> 'array'
     or jsonb_array_length(p_areas) > 40 then
    raise exception 'operation_invalid' using errcode = '22023';
  end if;
  if jsonb_array_length(p_areas) = 0 then
    raise exception 'no_areas' using errcode = '22023';
  end if;

  begin
    insert into core.firm_operation as o (org_id, states, channels, monthly_cases, hours_from, hours_to, saturdays,
      previous_system, keeps_finance, answered_at, answered_by, updated_at)
    values (
      firm,
      coalesce((select array_agg(distinct upper(btrim(v))) from jsonb_array_elements_text(
        case when jsonb_typeof(op -> 'states') = 'array' then op -> 'states' else '[]'::jsonb end) v), '{}'),
      coalesce((select array_agg(distinct btrim(v)) from jsonb_array_elements_text(
        case when jsonb_typeof(op -> 'channels') = 'array' then op -> 'channels' else '[]'::jsonb end) v), '{}'),
      nullif(op ->> 'monthly_cases', ''),
      nullif(op ->> 'hours_from', '')::time,
      nullif(op ->> 'hours_to', '')::time,
      coalesce((op ->> 'saturdays')::boolean, false),
      nullif(op ->> 'previous_system', ''),
      (op ->> 'keeps_finance')::boolean,
      now(),
      uid,
      now()
    )
    on conflict (org_id) do update set
      states = excluded.states, channels = excluded.channels, monthly_cases = excluded.monthly_cases,
      hours_from = excluded.hours_from, hours_to = excluded.hours_to, saturdays = excluded.saturdays,
      previous_system = excluded.previous_system, keeps_finance = excluded.keeps_finance,
      answered_at = coalesce(o.answered_at, excluded.answered_at), answered_by = excluded.answered_by,
      updated_at = excluded.updated_at;
  exception
    when check_violation or invalid_datetime_format or invalid_text_representation or datetime_field_overflow then
      raise exception 'operation_invalid' using errcode = '22023';
  end;

  for item in select value from jsonb_array_elements(p_areas) loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'operation_invalid' using errcode = '22023';
    end if;
    v_law := nullif(btrim(coalesce(item ->> 'law_area', '')), '');
    v_name := nullif(btrim(regexp_replace(coalesce(item ->> 'name', ''), '\s+', ' ', 'g')), '');
    v_source := case when item ->> 'source' = 'xray' then 'xray' else 'person' end;
    -- A name that is an area OneJur knows is that area; a module's only where the firm has the module.
    if v_law is null and v_name is not null then
      select l.key into v_law from ref.law_areas l
      where l.retired_at is null and lower(l.name) = lower(v_name)
        and (l.module_key is null or exists (
          select 1 from core.firm_modules fm where fm.org_id = firm and fm.module_key = l.module_key));
    end if;
    if v_law is not null then
      if not exists (select 1 from ref.law_areas l where l.key = v_law and l.retired_at is null) then
        raise exception 'area_unknown' using errcode = '22023';
      end if;
      if exists (
        select 1 from ref.law_areas l
        where l.key = v_law and l.module_key is not null
          and not exists (select 1 from core.firm_modules fm where fm.org_id = firm and fm.module_key = l.module_key)
      ) then
        continue;
      end if;
      select a.id into found_id from core.firm_areas a
      where a.org_id = firm and a.law_area = v_law and a.removed_at is null;
      if found_id is null then
        insert into core.firm_areas (org_id, law_area, name, source, created_by)
        select firm, l.key, l.name, v_source, uid from ref.law_areas l where l.key = v_law
        returning id into found_id;
        -- Its board on the Funil (F12, MK-002).
        perform private.funnel_stages_ensure(found_id);
      end if;
    else
      if v_name is null or char_length(v_name) not between 2 and 80 or v_name ~ '[[:cntrl:]]' then
        raise exception 'area_name_invalid' using errcode = '22023';
      end if;
      select a.id into found_id from core.firm_areas a
      where a.org_id = firm and a.removed_at is null and lower(btrim(a.name)) = lower(v_name);
      if found_id is null then
        insert into core.firm_areas (org_id, law_area, name, source, created_by)
        values (firm, null, v_name, 'person', uid)
        returning id into found_id;
        perform private.funnel_stages_ensure(found_id);
      end if;
    end if;
    kept := kept || found_id;
    found_id := null;
  end loop;

  -- The area of a module the firm has stays whatever was said.
  kept := kept || coalesce((
    select array_agg(a.id) from core.firm_areas a
    join ref.law_areas l on l.key = a.law_area
    where a.org_id = firm and a.removed_at is null and l.module_key is not null
      and exists (select 1 from core.firm_modules fm where fm.org_id = firm and fm.module_key = l.module_key)
  ), '{}');

  update core.firm_areas set removed_at = now(), removed_by = uid
  where org_id = firm and removed_at is null and not (id = any (kept));
  -- A script OneJur owed an area taken out is owed no longer.
  delete from core.area_script_writings w
  using core.firm_areas a
  where a.id = w.area_id and a.org_id = firm and a.removed_at is not null;

  select count(*)::int into total from core.firm_areas a where a.org_id = firm and a.removed_at is null;
  if total = 0 then
    raise exception 'no_areas' using errcode = '22023';
  end if;
  ceiling := private.areas_max(firm);
  if ceiling is not null and total > ceiling then
    raise exception 'areas_limit' using errcode = '22023', detail = ceiling::text;
  end if;

  perform private.record_audit('core.operation_saved', firm, 'firm', firm::text, jsonb_build_object('areas', total));
  -- Once the firm says how it works, OneJur writes its profile by itself (ID-035), the first time only.
  perform private.personality_first(firm, uid);
  -- An area added once the profile is approved gets its first script the same way (ID-036).
  perform private.area_scripts_first(firm, uid);
  return total;
end
$$;
