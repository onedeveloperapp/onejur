-- The facts of a petition's version, written for the client (parity IA-044), with the names given back; or why they
-- could not be written. Ready, the client is told on WhatsApp by the process notices (notice.piece_facts) and may read
-- them on the link. Only facts still being written of that version. Returns the state reached.
create or replace function worker.piece_facts_written(p_piece uuid, p_version int, p_body text, p_run uuid,
  p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f lawsuits.piece_facts;
begin
  select * into f from lawsuits.piece_facts x where x.piece_id = p_piece and x.status = 'writing'
    and x.version = p_version for update;
  if not found then
    return 'nothing';
  end if;
  if p_failure is not null or char_length(btrim(coalesce(p_body, ''))) < 20 then
    update lawsuits.piece_facts set status = 'failed', failure = coalesce(p_failure, 'answer_unusable'), run_id = p_run,
      updated_at = now()
    where piece_id = f.piece_id;
    return 'failed';
  end if;
  update lawsuits.piece_facts
  set status = 'ready', body = left(p_body, 8000), ready_at = now(), run_id = p_run, updated_at = now()
  where piece_id = f.piece_id;
  perform private.record_work('lawsuits.piece_facts_written', f.org_id, f.case_id, 'piece', f.piece_id::text);
  perform private.record_event('case', f.case_id::text, f.org_id, 'case.piece_facts_ready',
    jsonb_build_object('version', f.version));
  perform private.enqueue('msg.client_notice', f.case_id::text, f.org_id);
  perform private.enqueue('cases.state', f.case_id::text, f.org_id);
  return 'ready';
end
$$;
