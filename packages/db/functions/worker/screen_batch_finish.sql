-- The runner says a batch ended (parity TB-089): done when nothing of it waits, else stopped with why. Answers the code.
create or replace function worker.screen_batch_finish(p_batch uuid, p_claim int, p_error text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
begin
  select * into b from filing.batches x where x.id = p_batch for update;
  if not found or b.claims <> p_claim or b.status in ('done', 'stopped') then
    return 'not_working';
  end if;
  if p_error is not null then
    perform private.screen_batch_stop(b.id, case when p_error ~ '^[a-z_]{2,40}$' then p_error else 'stopped' end);
    return 'stopped';
  end if;
  if exists (select 1 from filing.submissions s where s.batch_id = b.id and s.state = 'reserved') then
    return 'packages_left';
  end if;
  update filing.batches set status = 'done', turn = null, waiting_for = null, ended_at = now() where id = b.id;
  delete from custody.batch_codes where batch_id = b.id;
  perform private.attention_close('filing.batch_waits', b.org_id, 'batch', b.id::text);
  perform private.record_audit('filing.batch_done', b.org_id, 'batch', b.id::text,
    jsonb_build_object('filed', (select count(*) from filing.submissions s where s.batch_id = b.id and s.state = 'filed')));
  return 'done';
end
$$;
