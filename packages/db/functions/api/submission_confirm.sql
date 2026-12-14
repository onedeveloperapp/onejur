-- The lawyer of a batch confirms, at aal2, the court's summary OneJur held while it learns the system (parity TB-092):
-- the filing goes on under its runner, now free to send. Only the batch's own lawyer, only a summary still held.
create or replace function api.submission_confirm(p_submission uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  s filing.submissions;
  b filing.batches;
begin
  select * into s from filing.submissions x where x.id = p_submission and x.org_id = firm for update;
  if not found then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  select * into b from filing.batches x where x.id = s.batch_id for update;
  if b.user_id is distinct from auth.uid() then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  if s.state <> 'reserved' or s.held_at is null or s.confirmed_at is not null or b.status <> 'waiting' then
    raise exception 'submission_not_held' using errcode = '22023';
  end if;
  update filing.submissions set confirmed_by = auth.uid(), confirmed_at = now(), updated_at = now() where id = s.id;
  update filing.batches set status = 'running', waiting_for = null, turn = 'platform' where id = b.id;
  perform private.attention_close('filing.batch_waits', firm, 'batch', b.id::text);
  perform private.enqueue('filing.browser_batch', b.id::text, firm) where b.way = 'browser';
  perform private.record_audit('filing.submission_confirmed', firm, 'submission', s.id::text,
    jsonb_build_object('batch', b.id));
  perform private.record_event('case', (select l.case_id::text from lawsuits.lawsuits l where l.id = s.lawsuit_id), firm,
    'case.filing_confirmed', jsonb_build_object('submission', s.id));
end
$$;
