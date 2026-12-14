-- The place of a picture the browser keeps of the court's screen (the summary held for the lawyer's word) or of the
-- court's receipt, reserved before its bytes are written: forgotten if never measured. Only for a filing of a batch
-- under its runner's number.
create or replace function worker.screen_file_reserve(p_submission uuid, p_claim int, p_purpose text, p_mime text,
  p_bytes bigint, p_name text)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  r ref.file_purposes;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into s from filing.submissions x where x.id = p_submission and x.claims = p_claim
    and x.state in ('reserved', 'sending');
  select * into r from ref.file_purposes x where x.purpose = p_purpose and p_purpose in ('filing_screen', 'filing_receipt');
  if s.id is null or r.purpose is null then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0 or p_bytes > r.max_bytes or not (p_mime = any (r.mimes)) then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  v_path := 'org/' || s.org_id::text || '/' || p_purpose || '/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, s.org_id, 'firm-files', v_path, p_purpose, left(p_name, 120), p_mime, p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, s.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
