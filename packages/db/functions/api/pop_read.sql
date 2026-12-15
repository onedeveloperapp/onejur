-- Who writes POPs sends the firm's written procedure (a PDF, a photo or a Word document) for OneJur to read the POP from
-- it (parity TR-033): the generic reading of F2 (ai.document_reads, the job ai.document_read on the interactive lane,
-- the task tarefas.pop.leitura, the rule tarefa-v1's popReadingOf). A file of the firm sent to be read (purpose
-- reading), kept or still being measured; the same file asked again while a reading waits or after one was done
-- answers that one. At most document_reads_per_day readings a day of Brasília per firm, shared with the other
-- readings. The reading fills, never decides: the person checks each step and saves the POP. On the record with the
-- reading's kind, never what it read. Returns the reading.
create or replace function api.pop_read(p_file uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.pop_writer();
  v_per_day int := coalesce(((select private.knobs()) ->> 'document_reads_per_day')::int, 200);
  f docs.files;
  v_id uuid;
begin
  select * into f from docs.files x where x.id = p_file and x.org_id = firm for update;
  if not found or f.deleted_at is not null or f.purpose <> 'reading' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;
  select r.id into v_id from ai.document_reads r
  where r.file_id = f.id and r.org_id = firm and r.reading = 'pop' and r.status <> 'failed'
  order by r.requested_at desc limit 1;
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from ai.document_reads r
      where r.org_id = firm and r.requested_at >= private.brasilia_start(private.brasilia_today())) >= v_per_day then
    raise exception 'reading_limit' using errcode = '54000';
  end if;
  insert into ai.document_reads (org_id, file_id, reading, requested_by)
  values (firm, f.id, 'pop', auth.uid())
  returning id into v_id;
  perform private.enqueue('ai.document_read', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('ai.document_read_asked', firm, 'file', f.id::text, jsonb_build_object('reading', 'pop'));
  return v_id;
end
$$;
