-- A person asks OneJur to read a file of their firm to start a registration (parity IA-064; docs/PLANO.md 4.7): an
-- identity or a proof of address (a person's fields), a filing's receipt or a cost's receipt. The reading runs on the
-- interactive lane (ai.document_read) and the form reads the row until it ends (ai.document_reads). A file still being
-- measured is read once it is kept; a rejected one is refused. The same file asked for the same reading while one
-- waits or after one was done answers that one, with nothing counted again; one that failed may be asked again. At
-- most document_reads_per_day a day of Brasília per firm. Never in a support visit. On the record with the reading's
-- kind, never what it read. A paper of the firm (firm_paper, parity ID-023) is asked by who manages the firm account,
-- may be a Word document, and what it says of the firm fills what the firm's record lacks. Returns the reading.
drop function if exists api.read_document(uuid, text);
create or replace function api.read_document(p_file uuid, p_reading text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_per_day int := coalesce(((select private.knobs()) ->> 'document_reads_per_day')::int, 200);
  f docs.files;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if p_reading is null or p_reading not in ('identity', 'address_proof', 'filing_receipt', 'case_cost',
     'firm_paper') then
    raise exception 'reading_unknown' using errcode = '22023';
  end if;
  if p_reading = 'firm_paper' and coalesce(private.firm_role()::text, '') not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into f from docs.files x where x.id = p_file and x.org_id = v_firm for update;
  if not found or f.deleted_at is not null then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;
  if f.state = 'stored' and f.mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
     and not (p_reading = 'firm_paper'
              and f.mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') then
    raise exception 'file_not_readable' using errcode = '22023';
  end if;

  select r.id into v_id from ai.document_reads r
  where r.file_id = f.id and r.org_id = v_firm and r.reading = p_reading and r.status <> 'failed'
  order by r.requested_at desc limit 1;
  if v_id is not null then
    return v_id;
  end if;

  if (select count(*) from ai.document_reads r
      where r.org_id = v_firm and r.requested_at >= private.brasilia_start(private.brasilia_today())) >= v_per_day then
    raise exception 'reading_limit' using errcode = '54000';
  end if;

  insert into ai.document_reads (org_id, file_id, reading, requested_by)
  values (v_firm, f.id, p_reading, auth.uid())
  returning id into v_id;
  perform private.enqueue('ai.document_read', v_id::text, v_firm, '{}'::jsonb, now());
  perform private.record_audit('ai.document_read_asked', v_firm, 'file', f.id::text,
    jsonb_build_object('reading', p_reading));
  return v_id;
end
$$;
