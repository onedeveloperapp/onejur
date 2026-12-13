-- Whether OneJur may approve a petition's version by itself as far as its client is concerned (parity IA-044): the
-- client confirmed the facts of that very version, or the firm waived the check for the piece saying why.
create or replace function private.piece_facts_ok(p_piece uuid, p_version int) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from lawsuits.piece_facts f
                 where f.piece_id = p_piece
                   and (f.status = 'waived' or (f.status = 'confirmed' and f.version = p_version)))
$$;
