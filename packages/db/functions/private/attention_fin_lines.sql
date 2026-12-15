-- The predicate of fin.linhas_esperando (the hourly check of attention): each account with lines OneJur left to a
-- person, with how many (private.finance_lines_attention says which).
create or replace function private.attention_fin_lines() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select l.org_id, 'account', l.account_id::text, null::uuid, null::uuid, min(l.created_at), null::timestamptz,
         null::timestamptz, jsonb_build_object('count', count(*)), null::core.firm_function[]
  from fin.statement_lines l
  join fin.statements s on s.id = l.statement_id
  where l.state = 'pending' and s.status = 'done'
    and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null)
  group by l.org_id, l.account_id
$$;
