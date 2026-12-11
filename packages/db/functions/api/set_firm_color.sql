-- Who manages the firm account chooses the firm's main colour (parity ID-032), or gives the choice back to the colour
-- OneJur read of the logo (p_color null). A firm with no logo may choose one too. On the record with where the colour
-- came from, never the colour. Returns set or unchanged.
create or replace function api.set_firm_color(p_color text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  v_color text := lower(nullif(btrim(coalesce(p_color, '')), ''));
  b core.firm_brands;
  v_new text;
  v_from text;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_color is not null and v_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'color_invalid' using errcode = '22023';
  end if;
  select * into b from core.firm_brands x where x.org_id = v_firm for update;
  v_new := coalesce(v_color, b.logo_color);
  v_from := case when v_color is not null then 'person' when b.logo_color is not null then 'logo' end;
  if b.color is not distinct from v_new and b.color_from is not distinct from v_from then
    return 'unchanged';
  end if;
  insert into core.firm_brands as t (org_id, color, color_from, updated_by)
  values (v_firm, v_new, v_from, auth.uid())
  on conflict (org_id) do update set
    color = excluded.color,
    color_from = excluded.color_from,
    updated_by = excluded.updated_by,
    updated_at = now();
  perform private.record_audit('core.color_set', v_firm, 'firm', v_firm::text,
    jsonb_build_object('from', coalesce(v_from, 'none')));
  return 'set';
end
$$;
