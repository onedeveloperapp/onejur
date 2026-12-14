-- The lawyer of a batch confirms the court's summary OneJur held while it learns the system (parity TB-092): in
-- OneJur at aal2, or in their linked extension's panel. The filing goes on under its runner, now free to send. Only the
-- batch's own lawyer, only a summary still held.
create or replace function private.submission_confirm(p_submission uuid, p_user uuid, p_firm uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s filing.submissions;
  b filing.batches;
begin
  select * into s from filing.submissions x where x.id = p_submission and x.org_id = p_firm for update;
  if not found then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  select * into b from filing.batches x where x.id = s.batch_id for update;
  if b.user_id is distinct from p_user then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  if s.state <> 'reserved' or s.held_at is null or s.confirmed_at is not null or b.status <> 'waiting' then
    raise exception 'submission_not_held' using errcode = '22023';
  end if;
  update filing.submissions set confirmed_by = p_user, confirmed_at = now(), updated_at = now() where id = s.id;
  update filing.batches set status = 'running', waiting_for = null, turn = 'platform' where id = b.id;
  perform private.attention_close('filing.batch_waits', p_firm, 'batch', b.id::text);
  perform private.enqueue('filing.browser_batch', b.id::text, p_firm) where b.way = 'browser';
  perform private.record_audit('filing.submission_confirmed', p_firm, 'submission', s.id::text,
    jsonb_build_object('batch', b.id, 'way', b.way));
  perform private.record_event('case', (select l.case_id::text from lawsuits.lawsuits l where l.id = s.lawsuit_id),
    p_firm, 'case.filing_confirmed', jsonb_build_object('submission', s.id));
end
$$;
