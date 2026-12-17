-- The net of mkt.art_timeout (I): an art asked and not drawn, with no job, gets one at the instant it was asked plus the
-- platform's hours. Returns how many it enqueued.
create or replace function worker.reconcile_art_timeout() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.art_timeout', a.id::text, a.org_id, '{}'::jsonb,
    a.asked_at + make_interval(hours => greatest(1, coalesce(((select s.value from ref.settings s
                                                               where s.key = 'content_arts')
                                                              ->> 'timeout_hours')::int, 48)))))::int
  from mkt.content_arts a
  where a.state = 'pedida'
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.art_timeout' and j.key = a.id::text)
$$;
