-- The person gives their photo (parity ID-039): a file of the firm, of the purpose photo, which they sent themself and
-- which was not rejected (one still being measured is taken, and shows once its measure ends). The photo it replaces
-- is taken back at once. On the record. Returns set or unchanged.
create or replace function api.set_my_photo(p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  f docs.files;
  v_before uuid;
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  select * into f from docs.files x where x.id = p_file and x.org_id = v_firm and x.uploaded_by = auth.uid() for update;
  if not found or f.deleted_at is not null or f.purpose <> 'photo' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;
  select m.photo_file_id into v_before from core.memberships m
  where m.org_id = v_firm and m.user_id = auth.uid() for update;
  if v_before = f.id then
    return 'unchanged';
  end if;
  update core.memberships m set photo_file_id = f.id where m.org_id = v_firm and m.user_id = auth.uid();
  perform private.photo_take_back(v_before, v_firm);
  perform private.record_audit('core.photo_set', v_firm, 'person', auth.uid()::text, jsonb_build_object('file', f.id));
  return 'set';
end
$$;
