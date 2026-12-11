-- The place of an envelope's signed PDF, reserved before its bytes are written (parity CA-049): a file of the purpose
-- issued, of the firm, forgotten if the keeping never finishes (docs.expire_reservation). Only while the envelope is
-- open; no row otherwise.
create or replace function worker.signature_reserve_signed(p_envelope uuid, p_bytes bigint)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
  v_number int;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.state = 'open' for update;
  if not found then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0
     or p_bytes > (select r.max_bytes from ref.file_purposes r where r.purpose = 'issued') then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  select c.number into v_number from cases.cases c where c.id = e.case_id;
  v_path := 'org/' || e.org_id::text || '/issued/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, e.org_id, 'firm-files', v_path, 'issued', 'procuracao-assinada-caso-' || v_number || '.pdf',
    'application/pdf', p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, e.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
