-- How many lines each view of the conciliation holds for an account (null for every one), the same filter as
-- api.fin_lines: what waits for a person, what OneJur decided, all of them, and how many OneJur is still deciding.
drop function if exists api.fin_line_counts(uuid);
create or replace function api.fin_line_counts(p_account uuid)
returns table (esperam bigint, by_one bigint, todas bigint, working bigint)
language sql stable security definer set search_path = ''
as $$
  select count(*) filter (where l.state = 'pending' and s.status = 'done'
                            and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null)),
         count(*) filter (where l.state <> 'pending' and l.decided_by_one),
         count(*),
         count(*) filter (where l.state = 'pending'
                            and not (s.status = 'done' and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null)))
  from fin.statement_lines l
  join fin.statements s on s.id = l.statement_id and s.status = 'done'
  where l.org_id = private.firm() and private.aal_ok() and private.finance_reads()
    and (p_account is null or l.account_id = p_account)
$$;
