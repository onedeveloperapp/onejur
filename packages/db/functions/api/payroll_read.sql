-- Who enters in the books sends the accountant's report of a month (parity TR-065): the month is opened if it was not
-- (a closed one refuses), and OneJur reads the report by the generic reading of F2 (ai.document_reads, the job
-- ai.document_read on the interactive lane, the task equipe.folha.leitura): each person's name, CPF, gross, charges,
-- benefits and net, nothing more. Once read, the lines come to the month by themselves (private.payroll_reading_apply,
-- from worker.document_read_done). A file of the payroll's purpose of the firm, kept or still being measured, never the
-- report of another month; the same file asked again for the month while its reading waits or after it was done
-- answers that reading. At most document_reads_per_day readings a day of Brasília per firm, shared with the other
-- readings. On the record with the reading's kind, never what it read. Answers the reading.
create or replace function api.payroll_read(p_month date, p_file uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate', false);
  v_first date := date_trunc('month', p_month)::date;
  v_per_day int := coalesce(((select private.knobs()) ->> 'document_reads_per_day')::int, 200);
  f docs.files;
  m work.payroll_months;
  v_id uuid;
begin
  if p_month is null or v_first < date '2000-01-01'
     or v_first > (date_trunc('month', private.brasilia_today()) + interval '1 month')::date then
    raise exception 'month' using errcode = '22023';
  end if;
  select * into f from docs.files x where x.id = p_file and x.org_id = firm for update;
  if not found or f.deleted_at is not null or f.purpose <> 'payroll' then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;
  if f.state = 'rejected' then
    raise exception 'file_rejected' using errcode = '22023';
  end if;
  if f.state = 'reserved' and f.finished_at is null then
    raise exception 'file_not_sent' using errcode = '22023';
  end if;
  if exists (select 1 from work.payroll_months x where x.file_id = f.id and x.org_id = firm and x.month <> v_first) then
    raise exception 'file_of_another_month' using errcode = '22023';
  end if;
  insert into work.payroll_months (org_id, month) values (firm, v_first)
  on conflict (org_id, month) do nothing;
  select * into m from work.payroll_months x where x.org_id = firm and x.month = v_first for update;
  if m.status = 'closed' then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  select r.id into v_id from ai.document_reads r
  where r.id = m.reading_id and r.file_id = f.id and r.status <> 'failed';
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from ai.document_reads r
      where r.org_id = firm and r.requested_at >= private.brasilia_start(private.brasilia_today())) >= v_per_day then
    raise exception 'reading_limit' using errcode = '54000';
  end if;
  insert into ai.document_reads (org_id, file_id, reading, requested_by)
  values (firm, f.id, 'payroll', auth.uid())
  returning id into v_id;
  update work.payroll_months set reading_id = v_id, updated_at = now() where id = m.id;
  perform private.enqueue('ai.document_read', v_id::text, firm, '{}'::jsonb, now());
  perform private.record_audit('ai.document_read_asked', firm, 'file', f.id::text,
    jsonb_build_object('reading', 'payroll'));
  return v_id;
end
$$;
