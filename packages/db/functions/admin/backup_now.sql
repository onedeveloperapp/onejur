-- "Fazer uma cópia agora" (parity OP-033): the operator queues the nightly dump now, through the queue the copies'
-- process takes (lane copias, one at a time); a dump already waiting is not queued twice. Audited, with whether one was
-- already waiting. Answers {outcome: 'queued' or 'waiting', up: whether the copies' process beat in 15 minutes}.
create or replace function admin.backup_now() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_waiting boolean;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  v_waiting := exists (select 1 from ops.jobs j where j.kind = 'ops.dump' and j.state = 'queued');
  if not v_waiting then
    perform private.enqueue('ops.dump', '', null, jsonb_build_object('asked_by', auth.uid()));
  end if;
  perform private.record_audit('admin.backup_asked', null, 'job_kind', 'ops.dump',
    jsonb_build_object('waiting', v_waiting));
  return jsonb_build_object(
    'outcome', case when v_waiting then 'waiting' else 'queued' end,
    'up', coalesce((select b.at > now() - interval '15 minutes' from ops.worker_beats b where b.process = 'copias'), false));
end
$$;
