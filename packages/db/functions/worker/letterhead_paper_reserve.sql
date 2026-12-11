-- The place of the paper OneJur copied (parity ID-033), reserved before its bytes are written, as a person's upload is:
-- a file of the purpose letterhead_paper, of the firm, whose reservation is forgotten with whatever bytes reached it if
-- the copy never finishes (docs.expire_reservation). Only while the letterhead still waits converting from the same
-- file; no row otherwise.
create or replace function worker.letterhead_paper_reserve(p_org uuid, p_source uuid, p_bytes bigint)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  perform 1 from core.firm_letterheads l
  where l.org_id = p_org and l.source_file_id = p_source and l.state = 'converting'
  for update;
  if not found then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0
     or p_bytes > (select r.max_bytes from ref.file_purposes r where r.purpose = 'letterhead_paper') then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  v_path := 'org/' || p_org::text || '/letterhead_paper/' || v_id::text;
  -- Never marked as sent (finished_at): the worker measures it itself once its bytes are written, so the measure's
  -- net never reads a path still empty.
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, p_org, 'firm-files', v_path, 'letterhead_paper', 'timbrado-papel.pdf', 'application/pdf', p_bytes,
    'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, p_org, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
