-- What the worker copies the firm's paper from, while its letterhead waits converting (parity ID-033): the file the
-- firm sent, where its bytes are, the type its measure found and the state of that measure (reserved while it runs,
-- rejected with why), and the most the copied paper may weigh (its purpose's limit). No row when nothing waits: the
-- letterhead was copied, sent anew under another job, or removed.
create or replace function worker.letterhead_target(p_org uuid)
returns table (source_file_id uuid, path text, mime text, file_state text, rejected_reason text, paper_most bigint)
language sql stable security definer set search_path = ''
as $$
  select f.id, f.path, f.mime, f.state, f.rejected_reason,
    (select r.max_bytes from ref.file_purposes r where r.purpose = 'letterhead_paper')
  from core.firm_letterheads l
  join docs.files f on f.id = l.source_file_id and f.org_id = l.org_id
  where l.org_id = p_org and l.state = 'converting'
$$;
