-- What OneJur writes the facts for the client from (parity IA-044): the petition's version whose facts are asked, its
-- text and the names of the case's people, which the AI never reads. Null when the facts are no longer being written.
create or replace function worker.piece_facts_target(p_piece uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', f.org_id, 'version', f.version,
    'body', (select v.body from lawsuits.piece_versions v where v.piece_id = f.piece_id and v.number = f.version),
    'names', coalesce((select jsonb_agg(pe.full_name order by pa.position, pa.added_at)
                       from cases.parties pa join core.people pe on pe.id = pa.person_id
                       where pa.case_id = f.case_id), '[]'::jsonb))
  from lawsuits.piece_facts f
  where f.piece_id = p_piece and f.status = 'writing'
$$;
