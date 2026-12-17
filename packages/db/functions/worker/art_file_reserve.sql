-- The place of a file OneJur drew of a piece's art (parity MK-050: a slide's JPEG, a carousel's PDF or ZIP), reserved
-- before its bytes are written, as a person's upload is: a file of the purpose content_art, of the firm, whose
-- reservation is forgotten with whatever bytes reached it if the drawing never ends (docs.expire_reservation). Only
-- while the version is still to be drawn; no row otherwise.
create or replace function worker.art_file_reserve(p_art uuid, p_name text, p_mime text, p_bytes bigint)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  a mkt.content_arts;
  r ref.file_purposes;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into a from mkt.content_arts x where x.id = p_art and x.state = 'pedida';
  if not found then
    return;
  end if;
  select * into r from ref.file_purposes x where x.purpose = 'content_art';
  if p_bytes is null or p_bytes <= 0 or p_bytes > r.max_bytes or not (p_mime = any (r.mimes))
     or p_name is null or p_name !~ '^[a-z0-9-]{1,48}[.](jpg|pdf|zip)$' then
    raise exception 'file_invalid' using errcode = '22023';
  end if;
  v_path := 'org/' || a.org_id::text || '/content_art/' || v_id::text;
  -- Never marked as sent (finished_at): the worker measures it itself once its bytes are written.
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, a.org_id, 'firm-files', v_path, 'content_art', p_name, p_mime, p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, a.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
