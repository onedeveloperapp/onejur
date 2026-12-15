-- fin.read_statement_pdf is due for every statement sent as a PDF still being read with no job for it (E: the hourly
-- net; beginning the statement enqueues it in its transaction).
create or replace function worker.reconcile_read_statement_pdf() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.read_statement_pdf', s.id::text, s.org_id))::int
  from fin.statements s
  where s.format = 'pdf' and s.pdf_state = 'reading' and s.status = 'open'
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.read_statement_pdf' and j.key = s.id::text)
$$;
