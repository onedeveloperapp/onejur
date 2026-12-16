-- The net of mkt.content_write (E, hourly): a piece whose pauta OneJur owes (to write or to shorten) with no job, that
-- did not fail in the last six hours, gets one. Returns how many it enqueued.
create or replace function worker.reconcile_content_write() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.content_write', p.id::text, p.org_id))::int
  from mkt.content_pieces p
  where p.work in ('write', 'shorten') and p.status in ('em_fila', 'produzindo')
    and (p.work_failed_at is null or p.work_failed_at < now() - interval '6 hours')
    and not exists (select 1 from ops.jobs j
                    where j.kind in ('mkt.content_write', 'mkt.content_rewrite') and j.key = p.id::text)
$$;
