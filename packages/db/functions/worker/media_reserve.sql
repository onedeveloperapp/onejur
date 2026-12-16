-- The firm's file a media received is kept in (parity AT-012): reserved before its bytes are written, among the
-- client's uploads, or, for an audio, among the audios OneJur hears (account_audio: what a phone records and WhatsApp
-- carries; the user, 2026-12-16); a type or a size the purpose does not take is refused and the message says so.
-- Returns the file and its path, or nothing when refused.
create or replace function worker.media_reserve(p_message uuid, p_bytes bigint, p_mime text, p_name text)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m msg.messages;
  r ref.file_purposes;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
  v_name text;
begin
  select * into m from msg.messages x where x.id = p_message and x.media_file_id is null for update;
  if not found then
    return;
  end if;
  select * into r from ref.file_purposes x
  where x.purpose = case when m.kind = 'audio' then 'account_audio' else 'upload' end;
  if p_bytes is null or p_bytes <= 0 or p_bytes > r.max_bytes or not (lower(coalesce(p_mime, '')) = any (r.mimes)) then
    update msg.messages set media_state = 'refused', updated_at = now() where id = m.id;
    return;
  end if;
  v_path := 'org/' || m.org_id::text || '/upload/' || v_id::text;
  v_name := coalesce(nullif(left(regexp_replace(btrim(coalesce(p_name, '')), '[[:cntrl:]]', '', 'g'), 200), ''),
                     'whatsapp-' || to_char(now(), 'YYYYMMDD-HH24MISS'));
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, m.org_id, 'firm-files', v_path, r.purpose, v_name, lower(p_mime), p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, m.org_id, '{}'::jsonb, v_until);
  update msg.messages set media_state = 'fetching', updated_at = now() where id = m.id;
  return query select v_id, v_path;
end
$$;
