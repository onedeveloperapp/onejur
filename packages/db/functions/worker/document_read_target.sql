-- What the worker needs to read a document, while its reading waits: the firm (with its name, which a paper of the
-- firm is read against), the reading's kind, who asked, and the
-- file (where its bytes are, what it is, whether it was kept, and why not). Null when the reading ended (another try
-- finished it) or no longer exists.
create or replace function worker.document_read_target(p_read uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', r.org_id,
    'reading', r.reading,
    -- What a document of the books is read for (F10, FI-010): the way of the money and the chart's categories.
    'context', r.context,
    'requested_by', r.requested_by,
    'firm', (select c.name from core.firms c where c.id = r.org_id),
    'file_state', f.state,
    'file_rejected', f.rejected_reason,
    'bucket', f.bucket,
    'path', f.path,
    'mime', f.mime,
    'bytes', f.bytes,
    'sha256', f.sha256)
  from ai.document_reads r
  join docs.files f on f.id = r.file_id and f.org_id = r.org_id
  where r.id = p_read and r.status = 'waiting'
$$;
