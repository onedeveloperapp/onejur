-- Who enters in the books sends a document for OneJur to read into a bill or an entry (FI-010, FI-024): the generic
-- reading of F2 (ai.document_reads, the job ai.document_read on the interactive lane, the task
-- financeiro.documento.leitura), with what its briefing needs kept on the reading (the way of the money, whether it
-- fills a bill or an entry, and the categories of the firm's chart that serve, by number: never a person's data). A file
-- of the books (purpose books) of the firm, kept or still being measured; the same file asked again while a reading
-- waits or after one was done answers that one. At most document_reads_per_day readings a day of Brasília per firm,
-- shared with the other readings. The reading fills, never decides: each field is checked by the person. On the record
-- with the reading's kind, never what it read. Answers the reading.
create or replace function api.fin_read_document(p_file uuid, p_direction text, p_target text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_per_day int := coalesce(((select private.knobs()) ->> 'document_reads_per_day')::int, 200);
  f docs.files;
  v_id uuid;
begin
  if coalesce(p_direction, '') not in ('pay', 'receive') or coalesce(p_target, '') not in ('bill', 'entry') then
    raise exception 'fields' using errcode = '22023';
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
  where r.file_id = f.id and r.org_id = firm and r.reading = 'finance_document' and r.status <> 'failed'
    and r.context ->> 'direction' = p_direction and r.context ->> 'target' = p_target
  order by r.requested_at desc limit 1;
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from ai.document_reads r
      where r.org_id = firm and r.requested_at >= private.brasilia_start(private.brasilia_today())) >= v_per_day then
    raise exception 'reading_limit' using errcode = '54000';
  end if;
  insert into ai.document_reads (org_id, file_id, reading, requested_by, context)
  values (firm, f.id, 'finance_document', auth.uid(), jsonb_build_object(
    'direction', p_direction, 'target', p_target,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.position, c.name)
      from fin.categories c
      where c.org_id = firm and c.archived_at is null
        and c.kind = any (case when p_direction = 'pay' then array['expense', 'partner_out']
                               else array['income', 'partner_in'] end)), '[]'::jsonb)))
  returning id into v_id;
  perform private.enqueue('ai.document_read', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('ai.document_read_asked', firm, 'file', f.id::text,
    jsonb_build_object('reading', 'finance_document'));
  return v_id;
end
$$;
