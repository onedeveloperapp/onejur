-- Who manages the firm account gives the firm's logo (parity ID-032): a file of the firm, of the purpose brand, sent and
-- not rejected (one still being measured is taken, and the view says so until its measure ends), with the main colour
-- the browser read of it by the rule marca-v1 (OneJur's reading, which may err; null when the logo has no colour of its
-- own). A colour a person chose stays; otherwise the logo's becomes the firm's. The logo it replaces is taken back at
-- once (docs.take_back_upload): its row first, its bytes after. On the record, and the reading in what OneJur did.
-- Returns set or unchanged.
create or replace function api.set_firm_logo(p_file uuid, p_color text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  v_color text := lower(nullif(btrim(coalesce(p_color, '')), ''));
  f docs.files;
  b core.firm_brands;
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
  select * into f from docs.files x where x.id = p_file and x.org_id = v_firm for update;
  if not found or f.deleted_at is not null or f.purpose <> 'brand' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;

  select * into b from core.firm_brands x where x.org_id = v_firm for update;
  if b.logo_file_id = f.id and b.logo_color is not distinct from v_color then
    return 'unchanged';
  end if;
  insert into core.firm_brands as t (org_id, logo_file_id, logo_color, color, color_from, rule, updated_by)
  values (v_firm, f.id, v_color, v_color, case when v_color is not null then 'logo' end, 'marca-v1', auth.uid())
  on conflict (org_id) do update set
    logo_file_id = excluded.logo_file_id,
    logo_color = excluded.logo_color,
    color = case when t.color_from = 'person' then t.color else excluded.logo_color end,
    color_from = case when t.color_from = 'person' then 'person' when excluded.logo_color is not null then 'logo' end,
    rule = excluded.rule,
    updated_by = excluded.updated_by,
    updated_at = now();

  if b.logo_file_id is not null and b.logo_file_id <> f.id then
    update docs.files set take_back_at = now() where id = b.logo_file_id and state = 'stored';
    perform private.enqueue('docs.take_back_upload', b.logo_file_id::text, v_firm, '{}'::jsonb, now());
  end if;
  perform private.record_audit('core.logo_set', v_firm, 'firm', v_firm::text,
    jsonb_build_object('file', f.id, 'color_read', v_color is not null));
  if v_color is not null then
    perform private.record_work('core.logo_color_read', v_firm, null, 'firm', v_firm::text);
  end if;
  return 'set';
end
$$;
