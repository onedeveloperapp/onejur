-- The facts of a petition's current version asked of OneJur, for the client to check (parity IA-044): once the version
-- has nothing left to complete and its facts are not the ones written already, nor waived by the firm.
create or replace function private.piece_facts_ask(p_piece uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.pieces;
begin
  select * into p from lawsuits.pieces x where x.id = p_piece;
  if not found or p.status not in ('review', 'approved') or p.version = 0 then
    return false;
  end if;
  if exists (select 1 from lawsuits.piece_versions v where v.piece_id = p.id and v.number = p.version
             and v.reading -> 'blockers' ? 'to_complete') then
    return false;
  end if;
  if exists (select 1 from lawsuits.piece_facts f where f.piece_id = p.id
             and (f.status = 'waived' or (f.version = p.version and f.status <> 'failed'))) then
    return false;
  end if;
  insert into lawsuits.piece_facts (piece_id, org_id, case_id, version, status)
  values (p.id, p.org_id, p.case_id, p.version, 'writing')
  on conflict (piece_id) do update set version = excluded.version, status = 'writing', body = null, ready_at = null,
    client_note = null, answered_at = null, failure = null, updated_at = now();
  perform private.enqueue('lawsuits.piece_facts_write', p.id::text, p.org_id);
  return true;
end
$$;
