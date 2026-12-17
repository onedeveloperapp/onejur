-- What a firm's simulators turned on or off leave to read again (the user, 2026-12-16): what was read where the firm
-- stood is not what the other side holds. Each reading of a registration at the bar of the firm's people starts again
-- from the setting's first days, due now; each filed lawsuit's course is due now. A reading already waiting in the queue
-- is brought forward and the worker woken; one not there yet is put there, due now, by its reconciler at the next tick
-- (the operator enqueues for no firm, private.enqueue). What was already kept stays kept, once.
create or replace function private.stand_ins_switched(p_firm uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update lawsuits.djen_reads r
  set through = null, next_at = now(), attempts = 0, failed_at = null, last_code = null
  where r.org_id = p_firm;
  update lawsuits.course_reads c set next_at = now(), failures = 0, failure = null where c.org_id = p_firm;
  update ops.jobs j set run_at = now(), updated_at = now()
  where j.state = 'queued' and j.org_id = p_firm and j.kind in ('lawsuits.djen_capture', 'lawsuits.read_course')
    and j.run_at > now();
  perform pg_notify('jobs', k.lane)
  from ops.job_kinds k where k.kind in ('lawsuits.djen_capture', 'lawsuits.read_course')
  group by k.lane;
  -- A stand-in connected (the signature platform's, the WhatsApp simulator) counts in the setup only while the
  -- operator keeps the firm's simulators on: its steps are owed again, or done again, at once.
  perform private.setup_refresh(p_firm);
end
$$;
