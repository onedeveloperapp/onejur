-- The net of mkt.art_ask (I): a written piece whose day is five days away or less, still in the queue, with no job,
-- gets one now. Returns how many it enqueued.
create or replace function worker.reconcile_art_ask() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.art_ask', p.id::text, p.org_id))::int
  from mkt.content_pieces p
  where p.status = 'em_fila' and p.work is null and p.written_at is not null
    and p.planned_on <= private.brasilia_today() + 5
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.art_ask' and j.key = p.id::text)
$$;
