-- The worker's measure of a reserved file, applied in the transaction that ends its job: kept when the bytes are of a
-- type the purpose takes and within its size, rejected otherwise, with the reason; `p_reason` is the worker's own
-- (not_uploaded: no bytes at the path; too_large: the size alone said so, unread). A rejected file's bytes are removed
-- by ops.storage_remove; a kept file of a purpose that takes files back stores the instant it is due (take_back_at,
-- the tick's net) and gets its docs.take_back_upload then. A purpose that takes images of a largest size (the brand's
-- 800 by 400) rejects one whose size could not be read (image_unreadable) or is larger (image_too_large); an image's
-- size is kept with it. A file measured once is never measured again: the state it has is the answer.
drop function if exists worker.file_measured(uuid, text, bigint, text, integer, text);
create or replace function worker.file_measured(
  p_file uuid,
  p_sha256 text,
  p_bytes bigint,
  p_mime text,
  p_pages integer,
  p_reason text default null,
  p_width integer default null,
  p_height integer default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f docs.files;
  r ref.file_purposes;
  v_mime text := lower(nullif(btrim(coalesce(p_mime, '')), ''));
  v_reason text := p_reason;
begin
  select * into f from docs.files x where x.id = p_file for update;
  if not found then
    return 'gone';
  end if;
  if f.state <> 'reserved' then
    return f.state;
  end if;
  select * into r from ref.file_purposes x where x.purpose = f.purpose;
  if v_reason is null then
    if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' or p_bytes is null or p_bytes < 0 then
      raise exception 'measure_invalid' using errcode = '22023';
    end if;
    v_reason := case
      when p_bytes = 0 then 'empty'
      when v_mime is null or not v_mime = any (r.mimes) then 'type_not_allowed'
      when p_bytes > r.max_bytes then 'too_large'
      when r.max_width is not null and (coalesce(p_width, 0) < 1 or coalesce(p_height, 0) < 1) then 'image_unreadable'
      when r.max_width is not null and (p_width > r.max_width or p_height > r.max_height) then 'image_too_large'
    end;
  end if;

  update docs.files set
    state = case when v_reason is null then 'stored' else 'rejected' end,
    sha256 = case when v_reason is null then p_sha256 end,
    bytes = coalesce(p_bytes, bytes),
    mime = coalesce(v_mime, mime),
    pages = case when v_reason is null and p_pages > 0 then p_pages end,
    width = case when v_reason is null and p_width > 0 and p_height > 0 then p_width end,
    height = case when v_reason is null and p_width > 0 and p_height > 0 then p_height end,
    rejected_reason = v_reason,
    measured_at = now(),
    take_back_at = case when v_reason is null and r.take_back_hours is not null
      then f.created_at + make_interval(hours => r.take_back_hours) end
  where id = f.id;

  perform private.record_audit(
    case when v_reason is null then 'docs.file_stored' else 'docs.file_rejected' end, f.org_id, 'file', f.id::text,
    jsonb_strip_nulls(jsonb_build_object('purpose', f.purpose, 'mime', v_mime, 'bytes', p_bytes, 'reason', v_reason)));
  if v_reason is not null then
    perform private.enqueue('ops.storage_remove', f.bucket || ':' || f.path, f.org_id,
      jsonb_build_object('bucket', f.bucket, 'path', f.path), now());
  elsif r.take_back_hours is not null then
    perform private.enqueue('docs.take_back_upload', f.id::text, f.org_id, '{}'::jsonb,
      f.created_at + make_interval(hours => r.take_back_hours));
  end if;
  -- An attachment of a lawsuit kept: the lawsuit's package, built without it, is checked again and built with it.
  if v_reason is null and f.purpose = 'lawsuit_attachment' then
    perform private.enqueue('filing.package_check', k.id::text, f.org_id)
    from lawsuits.attachments a join filing.packages k on k.lawsuit_id = a.lawsuit_id and k.status = 'built'
    where a.file_id = f.id;
  end if;
  return case when v_reason is null then 'stored' else 'rejected' end;
end
$$;
