-- The lines of the firm's statements, a page at a time (FI-022), to who reads the books: by view (esperam: what OneJur
-- left to a person; onejur: what OneJur decided, by its rule or by the AI, with the rule that decided it; todas) and by
-- account (null for every one); the newest day first; only the lines of a statement whose import ended. Each line says
-- its state, whether it waits for a person or OneJur is still at it, what decided it (OneJur, which rule, or who), the
-- entry it became and OneJur's suggestion of the AI. `total` counts the filter's rows.
drop function if exists api.fin_lines(text, uuid, int, int);
create or replace function api.fin_lines(p_view text, p_account uuid, p_page int, p_size int)
returns table (
  id uuid,
  statement_id uuid,
  account_id uuid,
  account_name text,
  posted_on text,
  cents bigint,
  memo text,
  state text,
  waits boolean,
  working boolean,
  repeated boolean,
  undone boolean,
  decided_by_one boolean,
  decided_rule text,
  decided_by_name text,
  decided_at timestamptz,
  entry_id uuid,
  entry_kind text,
  category_name text,
  counterparty text,
  suggested_category_id uuid,
  suggested_category_name text,
  suggested_counterparty text,
  suggested_sure boolean,
  total bigint
)
language sql stable security definer set search_path = ''
as $$
  with rows as (
    select l.id, l.statement_id, l.account_id, a.name as account_name, l.posted_on, l.cents, l.memo, l.state,
           l.state = 'pending' and s.status = 'done'
             and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null) as waits,
           l.state = 'pending'
             and not (s.status = 'done' and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null))
             as working,
           l.repeat_of is not null as repeated, l.undone_at is not null as undone, l.decided_by_one, l.decided_rule,
           p.display_name as decided_by_name, l.decided_at, l.entry_id, e.kind as entry_kind,
           c.name as category_name, e.counterparty, l.ai_category_id, ac.name as ai_category_name, l.ai_counterparty,
           l.ai_sure, l.created_at
    from fin.statement_lines l
    join fin.statements s on s.id = l.statement_id and s.status = 'done'
    join fin.accounts a on a.id = l.account_id
    left join fin.entries e on e.id = l.entry_id
    left join fin.categories c on c.id = e.category_id
    left join fin.categories ac on ac.id = l.ai_category_id
    left join core.profiles p on p.id = l.decided_by
    where l.org_id = private.firm() and private.aal_ok() and private.finance_reads()
      and (p_account is null or l.account_id = p_account)
  )
  select r.id, r.statement_id, r.account_id, r.account_name, r.posted_on::text, r.cents, r.memo, r.state, r.waits,
         r.working, r.repeated, r.undone, r.decided_by_one, r.decided_rule, r.decided_by_name, r.decided_at,
         r.entry_id, r.entry_kind, r.category_name, r.counterparty, r.ai_category_id, r.ai_category_name,
         r.ai_counterparty, r.ai_sure, count(*) over ()
  from rows r
  where case coalesce(p_view, 'esperam')
    when 'onejur' then r.state <> 'pending' and r.decided_by_one
    when 'todas' then true
    else r.waits
  end
  order by r.posted_on desc, r.created_at desc, r.id
  limit greatest(least(coalesce(p_size, 50), 200), 1)
  offset greatest(coalesce(p_page, 1) - 1, 0) * greatest(least(coalesce(p_size, 50), 200), 1)
$$;
