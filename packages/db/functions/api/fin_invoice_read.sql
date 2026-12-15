-- Who enters in the books sends the PDF or the photo of the invoice the firm issued of a fee received, for OneJur to
-- read its number, day, value, taker and code of verification (FI-073): the generic reading of F2 (ai.document_reads,
-- the job ai.document_read on the interactive lane, the task financeiro.nota.leitura, the rule nota-fiscal). A file of
-- the books (purpose books) of the firm, kept or still being measured, for a fee received of the firm; the same file
-- asked again while a reading waits or after one was done answers that one. At most document_reads_per_day readings a
-- day of Brasília per firm, shared with the other readings. The reading fills, never decides: the person checks each
-- field and records the invoice. On the record with the reading's kind, never what it read. Answers the reading.
drop function if exists api.fin_invoice_read(uuid, uuid);
create or replace function api.fin_invoice_read(p_entry uuid, p_file uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_per_day int := coalesce(((select private.knobs()) ->> 'document_reads_per_day')::int, 200);
  f docs.files;
  v_id uuid;
begin
  if not exists (
    select 1 from fin.entries e join fin.categories c on c.id = e.category_id
    where e.id = p_entry and e.org_id = firm and e.cancelled_at is null and e.kind = 'income'
      and c.code in ('receita.contratuais', 'receita.exito', 'receita.sucumbencia')) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into f from docs.files x where x.id = p_file and x.org_id = firm for update;
  if not found or f.deleted_at is not null or f.purpose <> 'books' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;
  select r.id into v_id from ai.document_reads r
  where r.file_id = f.id and r.org_id = firm and r.reading = 'invoice' and r.status <> 'failed'
  order by r.requested_at desc limit 1;
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from ai.document_reads r
      where r.org_id = firm and r.requested_at >= private.brasilia_start(private.brasilia_today())) >= v_per_day then
    raise exception 'reading_limit' using errcode = '54000';
  end if;
  insert into ai.document_reads (org_id, file_id, reading, requested_by)
  values (firm, f.id, 'invoice', auth.uid())
  returning id into v_id;
  perform private.enqueue('ai.document_read', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('ai.document_read_asked', firm, 'file', f.id::text,
    jsonb_build_object('reading', 'invoice'));
  return v_id;
end
$$;
