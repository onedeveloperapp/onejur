-- The place of a paper's PDF, reserved before its bytes are written (parity CA-058), as the letterhead's is: a file of
-- the purpose issued, of the firm, forgotten with whatever bytes reached it if the issue never finishes
-- (docs.expire_reservation). Only while the paper is being issued; no row otherwise.
create or replace function worker.paper_reserve(p_paper uuid, p_bytes bigint)
returns table (file_id uuid, path text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  x docs.case_papers;
  v_number int;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_until timestamptz := now() + interval '30 minutes';
begin
  select * into x from docs.case_papers p where p.id = p_paper and p.state = 'issuing' for update;
  if not found then
    return;
  end if;
  if p_bytes is null or p_bytes <= 0
     or p_bytes > (select r.max_bytes from ref.file_purposes r where r.purpose = 'issued') then
    raise exception 'size_invalid' using errcode = '22023';
  end if;
  select c.number into v_number from cases.cases c where c.id = x.case_id;
  v_path := 'org/' || x.org_id::text || '/issued/' || v_id::text;
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
  values (v_id, x.org_id, 'firm-files', v_path, 'issued', 'procuracao-caso-' || v_number || '.pdf', 'application/pdf',
    p_bytes, 'reserved', v_until);
  perform private.enqueue('docs.expire_reservation', v_id::text, x.org_id, '{}'::jsonb, v_until);
  return query select v_id, v_path;
end
$$;
