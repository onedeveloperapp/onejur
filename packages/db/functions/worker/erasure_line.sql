-- A line of the erasures' log, as the copies' process appends it outside (ops.erasure_log): ids and instant only.
create or replace function worker.erasure_line(p_id bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'firm', l.firm, 'subject', l.subject, 'done_at', l.done_at,
                            'logged', l.logged_at is not null)
  from ops.erasure_lines l where l.id = p_id
$$;
