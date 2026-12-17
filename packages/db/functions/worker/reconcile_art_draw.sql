-- The net of mkt.art_draw (E): an art asked, still the piece's, with no job, gets one now. Returns how many it enqueued.
create or replace function worker.reconcile_art_draw() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.art_draw', a.id::text, a.org_id))::int
  from mkt.content_arts a
  join mkt.content_pieces p on p.id = a.piece_id
  where a.state = 'pedida' and p.status = 'produzindo' and p.art_version = a.version
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.art_draw' and j.key = a.id::text)
$$;
