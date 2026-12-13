-- The planned lawsuits of a case whose petition OneJur starts by itself (parity IA-032; decision start_piece): the plan
-- confirmed, the opposing party named, the client's account in order and not contested by the client, no piece yet.
create or replace function private.piece_due(p_case uuid) returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select l.id
  from lawsuits.lawsuits l
  join cases.account_order o on o.case_id = l.case_id
  where l.case_id = p_case and l.status = 'planned' and l.confirmed_at is not null and l.opponent_name is not null
    and o.state = 'ready' and o.client_answer is distinct from 'contested'
    and not exists (select 1 from lawsuits.pieces p where p.lawsuit_id = l.id)
    and (select m.mode from private.autonomy_mode(l.org_id, 'start_piece') m) = 'auto'
$$;
