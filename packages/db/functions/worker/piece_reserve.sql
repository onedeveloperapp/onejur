-- The place of an approved piece's PDF, reserved before its bytes are written (parity IA-039), as a paper's is: a file
-- of the purpose issued, forgotten if the issue never finishes. Only while the piece is approved and not issued, or
-- receiving the petition a lawyer sent ready (2026-12-17).
create or replace function worker.piece_reserve(p_piece uuid, p_bytes bigint)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
  v_number int;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into p from lawsuits.pieces x where x.id = p_piece and x.status in ('approved', 'receiving') and x.file_id is null
  for update;
  if not found then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0
     or p_bytes > (select r.max_bytes from ref.file_purposes r where r.purpose = 'issued') then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  select c.number into v_number from cases.cases c where c.id = p.case_id;
  v_path := 'org/' || p.org_id::text || '/issued/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, p.org_id, 'firm-files', v_path, 'issued', 'peticao-caso-' || v_number || '.pdf', 'application/pdf',
    p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, p.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
