-- The net of mkt.content_rewrite (E, hourly): a piece a person asked to change with no job, that did not fail in the
-- last six hours, gets one. Returns how many it enqueued.
create or replace function worker.reconcile_content_rewrite() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.content_rewrite', p.id::text, p.org_id))::int
  from mkt.content_pieces p
  where p.work = 'rewrite' and p.status in ('em_fila', 'produzindo')
    and (p.work_failed_at is null or p.work_failed_at < now() - interval '6 hours')
    and not exists (select 1 from ops.jobs j
                    where j.kind in ('mkt.content_write', 'mkt.content_rewrite') and j.key = p.id::text)
$$;
