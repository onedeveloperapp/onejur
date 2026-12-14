-- A batch on the court's screen stops with why (parity TB-089, TB-096): what of it was never sent is let go, its
-- package ready again; what was or may have been sent stays as it is, never let go. Its code is forgotten, and the
-- lawyer is told on the bell where the stop is not theirs. Returns how many were let go.
create or replace function private.screen_batch_stop(p_batch uuid, p_reason text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b filing.batches;
  n int;
begin
  select * into b from filing.batches x where x.id = p_batch for update;
  if not found or b.status in ('done', 'stopped') then
    return 0;
  end if;
  update filing.submissions set state = 'released', ended_at = now(), updated_at = now()
  where batch_id = b.id and state = 'reserved';
  get diagnostics n = row_count;
  delete from custody.batch_codes where batch_id = b.id;
  update filing.batches set status = 'stopped', stopped_reason = left(coalesce(p_reason, 'stopped'), 40), turn = null,
    waiting_for = null, ended_at = now()
  where id = b.id;
  perform private.enqueue('filing.package_check', s.package_id::text, b.org_id)
  from filing.submissions s where s.batch_id = b.id and s.state = 'released';
  perform private.attention_close('filing.batch_waits', b.org_id, 'batch', b.id::text);
  if coalesce(p_reason, '') <> 'lawyer_stopped' then
    perform private.notify(b.user_id, b.org_id, 'protocolo', 'tribunais.bell.batch_stopped', 'batch_stopped:' || b.id::text,
      jsonb_build_object('released', n, 'reason', p_reason), '/protocolo');
  end if;
  perform private.record_audit('filing.batch_stopped', b.org_id, 'batch', b.id::text,
    jsonb_build_object('released', n, 'reason', p_reason));
  return n;
end
$$;
