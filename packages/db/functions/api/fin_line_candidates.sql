-- What the panel "Decidir" reads when it opens (FI-018, FI-022), to who enters in the books: the line (its account,
-- day, value and memo, whether it is a possible repetition and of which line), OneJur's suggestion of the AI (the
-- category, who, whether it was sure), the open bills of its way around its day (finance_lines' days, the closest value
-- and day first, at most eight), the entries written by hand in its account of its value no line shows yet (at most
-- eight), and, for a line already decided, what decided it. Null for a line of another firm or below the level that
-- enters.
create or replace function api.fin_line_candidates(p_line uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with k as (
    select coalesce(((select private.knobs()) -> 'finance_lines' ->> 'bill_days_before')::int, 30) as before,
           coalesce(((select private.knobs()) -> 'finance_lines' ->> 'bill_days_after')::int, 60) as after,
           coalesce(((select private.knobs()) -> 'finance_lines' ->> 'match_days')::int, 5) as match
  ),
  l as (
    select x.*, a.name as account_name
    from fin.statement_lines x
    join fin.accounts a on a.id = x.account_id
    where x.id = p_line and x.org_id = private.firm() and private.aal_ok()
      and private.finance_level() in ('operate', 'configure')
  )
  select jsonb_build_object(
    'line', jsonb_build_object('id', l.id, 'account_id', l.account_id, 'account_name', l.account_name,
                               'posted_on', l.posted_on, 'cents', l.cents, 'memo', l.memo, 'state', l.state,
                               'undone', l.undone_at is not null, 'decided_by_one', l.decided_by_one,
                               'decided_rule', l.decided_rule,
                               'repeat_of', (select jsonb_build_object('posted_on', r.posted_on, 'memo', r.memo,
                                                                       'state', r.state)
                                             from fin.statement_lines r where r.id = l.repeat_of)),
    'suggestion', case when l.ai_asked then jsonb_build_object(
                    'category_id', l.ai_category_id,
                    'category_name', (select c.name from fin.categories c where c.id = l.ai_category_id),
                    'category_kind', (select c.kind from fin.categories c where c.id = l.ai_category_id),
                    'counterparty', l.ai_counterparty, 'sure', coalesce(l.ai_sure, false)) end,
    'bills', coalesce((
      select jsonb_agg(to_jsonb(q) - 'o1' - 'o2' order by q.o1, q.o2, q.id)
      from (
        select b.id, b.counterparty, b.description, b.cents - b.paid_cents as rest_cents, b.due_on,
               abs(b.cents - b.paid_cents - abs(l.cents)) as o1, abs(b.due_on - l.posted_on) as o2
        from fin.bills b, k
        where b.org_id = l.org_id and b.status = 'open' and b.cents > b.paid_cents
          and b.direction = case when l.cents > 0 then 'receive' else 'pay' end
          and l.posted_on between b.due_on - k.before and b.due_on + k.after
        order by o1, o2, b.id
        limit 8) q), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(to_jsonb(q) - 'o1' order by q.o1, q.id)
      from (
        select e.id, e.occurred_on, e.counterparty, e.description, c.name as category_name,
               abs(e.occurred_on - l.posted_on) as o1
        from fin.entries e
        cross join k
        left join fin.categories c on c.id = e.category_id
        where e.org_id = l.org_id and e.account_id = l.account_id and e.cents = l.cents and e.cancelled_at is null
          and e.statement_line_id is null and abs(e.occurred_on - l.posted_on) <= greatest(k.match, 31)
        order by o1, e.id
        limit 8) q), '[]'::jsonb))
  from l
$$;
