-- The net of ref.radar_read (I): each source whose next reading is due and has no job gets one. Returns how many it
-- enqueued.
create or replace function worker.reconcile_radar_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('ref.radar_read', s.source, null, '{}'::jsonb, now()))::int
  from ref.radar_sources s
  where s.next_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'ref.radar_read' and j.key = s.source)
$$;
