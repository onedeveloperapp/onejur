-- What OneJur reads to write the order of a case's facts (cases.account_order): the case's area and kind, every
-- account ready in the order they came, the order before with what the client said wrong in it and what a person of
-- the firm asked to change, and the answers given. Null unless the order is being written.
create or replace function worker.account_order_target(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'area', ar.name,
    'case_type', c.case_type,
    'accounts', coalesce((select jsonb_agg(a.text order by a.created_at) from cases.accounts a
                          where a.case_id = c.id and a.state = 'ready'), '[]'::jsonb),
    'previous', o.chronology,
    'client_note', o.client_note,
    'firm_note', o.firm_note,
    'answers', coalesce((select jsonb_agg(jsonb_build_object('pergunta', n.question, 'resposta', n.answer)
                                          order by n.round, n.created_at)
                         from cases.answers n where n.case_id = c.id and n.answer is not null), '[]'::jsonb))
  from cases.account_order o
  join cases.cases c on c.id = o.case_id
  left join core.firm_areas ar on ar.id = c.area_id
  where o.case_id = p_case and o.state = 'ordering'
$$;
