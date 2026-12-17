-- The art a piece waits for, given up (parity MK-045, MK-047): its texts change or it left the board, so what OneJur
-- was drawing is no longer the piece's. The drawing that ends after it is stale, and its files go back.
create or replace function private.art_drop_asked(p_piece uuid) returns void
language sql volatile security definer set search_path = ''
as $$
  update mkt.content_arts set state = 'substituida', updated_at = now()
  where piece_id = p_piece and state = 'pedida'
$$;
