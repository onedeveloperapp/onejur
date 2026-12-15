-- What the AI reads of a statement sent as a PDF (FI-016; fin.read_statement_pdf): its firm and its file (where its
-- bytes are, its type, its size and whether it is still being measured). Null when the statement is no longer being
-- read. Only the worker.
create or replace function worker.statement_pdf_target(p_statement uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', s.org_id, 'statement_id', s.id, 'file_state', f.state,
                            'file_rejected', f.rejected_reason, 'bucket', f.bucket, 'path', f.path, 'mime', f.mime,
                            'bytes', f.bytes, 'sha256', coalesce(f.sha256, s.file_sha256))
  from fin.statements s
  left join docs.files f on f.id = s.file_id
  where s.id = p_statement and s.format = 'pdf' and s.pdf_state = 'reading' and s.status = 'open'
$$;
