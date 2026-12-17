-- A written piece's day is five days away (parity MK-041; mkt.art_ask): OneJur draws its art, which takes it to the
-- lawyer once drawn. Answers the piece's status.
create or replace function worker.content_advance(p_piece uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p mkt.content_pieces;
begin
  select * into p from mkt.content_pieces x where x.id = p_piece;
  if not found then
    return 'gone';
  end if;
  if p.status <> 'em_fila' or p.written_at is null or p.work is not null
     or p.planned_on - 5 > private.brasilia_today() then
    return p.status;
  end if;
  return private.art_ask(p.id, null);
end
$$;
