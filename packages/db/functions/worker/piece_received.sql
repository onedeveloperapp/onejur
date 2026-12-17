-- A petition a lawyer sent ready, made the petition's PDF (2026-12-17): the PDF stored and measured is the piece's
-- file, issued as OneJur's own would be, and the filing package follows it where the firm lets OneJur ask it; or the
-- file did not serve, and the piece waits for a lawyer with why (sent_unreadable, sent_too_large, sent_unconverted).
-- Only a piece receiving the file the worker read: a lawyer who sent another meanwhile has it made in its turn, and
-- this result is dropped. Returns the state it reached.
create or replace function worker.piece_received(p_piece uuid, p_source uuid, p_file uuid, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
begin
  select * into p from lawsuits.pieces x
  where x.id = p_piece and x.status = 'receiving' and x.source_file_id is not distinct from p_source for update;
  if not found then
    return 'nothing';
  end if;
  if p_failure is not null then
    update lawsuits.pieces set status = 'failed', failure = p_failure, updated_at = now() where id = p.id;
    perform private.attention_open('lawsuits.piece_review', p.org_id, 'piece', p.id::text, p.case_id);
    perform private.enqueue('cases.state', p.case_id::text, p.org_id);
    return 'failed';
  end if;
  if not exists (select 1 from docs.files f where f.id = p_file and f.org_id = p.org_id and f.state = 'stored') then
    raise exception 'file_not_stored' using errcode = '22023';
  end if;
  update lawsuits.pieces set status = 'issued', file_id = p_file, issued_at = now(), updated_at = now()
  where id = p.id;
  perform private.record_event('case', p.case_id::text, p.org_id, 'case.piece_issued', '{}'::jsonb);
  perform private.record_audit('lawsuits.piece_received', p.org_id, 'piece', p.id::text, '{}'::jsonb);
  -- The filing package follows the petition where the firm lets OneJur ask it (request_package; TB-072).
  if (select m.mode from private.autonomy_mode(p.org_id, 'request_package') m) = 'auto' then
    perform private.package_start(p.lawsuit_id, true);
  end if;
  perform private.enqueue('cases.state', p.case_id::text, p.org_id);
  return 'issued';
end
$$;
