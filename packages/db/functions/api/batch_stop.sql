-- A lawyer stops their batch (parity TB-089, TB-096): what was never sent is let go, and its package is ready again;
-- what was or may have been sent stays as it is, never let go.
create or replace function api.batch_stop(p_batch uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  b filing.batches;
  n int;
begin
  select * into b from filing.batches x where x.id = p_batch and x.org_id = firm for update;
  if not found or b.user_id <> auth.uid() then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  update filing.submissions set state = 'released', ended_at = now(), updated_at = now()
  where batch_id = b.id and state = 'reserved';
  get diagnostics n = row_count;
  update filing.batches set status = 'stopped', stopped_reason = 'lawyer_stopped', turn = null, ended_at = now()
  where id = b.id and status not in ('done', 'stopped');
  perform private.enqueue('filing.package_check', s.package_id::text, firm)
  from filing.submissions s where s.batch_id = b.id and s.state = 'released';
  perform private.record_audit('filing.batch_stopped', firm, 'batch', b.id::text, jsonb_build_object('released', n));
  return n;
end
$$;
