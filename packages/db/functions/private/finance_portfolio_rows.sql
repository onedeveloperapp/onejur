-- The books' sheets of the whole portfolio a firm takes when it leaves (FI-076; F9's api.portfolio_page reads the books
-- only through here): `lancamentos`, every entry, the cancelled ones with when and why, by its day, its month, its
-- account, its kind, its category, its cost center, its value, who and what it was of, its case and whether OneJur wrote
-- it; and `contas`, every bill to pay and to receive with where it stands, what was paid of it, its days and its
-- reason when closed. Leaving OneJur is the firm's right: the test cases' cut leaves none of the books out, as the
-- books are the firm's money. In a fixed order that ends in the row's id, p_size + 1 rows from p_skip, so the caller
-- says whether another page follows. Null for a sheet that is not the books'.
create or replace function private.finance_portfolio_rows(p_org uuid, p_sheet text, p_size int, p_skip int)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  answer jsonb;
begin
  case p_sheet
    when 'lancamentos' then
      select coalesce(jsonb_agg(jsonb_build_object(
        'occurred_on', r.occurred_on, 'competence_on', r.competence_on, 'account', r.account, 'entry_kind', r.kind,
        'category', r.category, 'center', r.center, 'cents', r.cents, 'counterparty', r.counterparty,
        'description', r.description, 'case', r.case_number, 'by_one', r.by_one,
        'cancelled_at', to_char(r.cancelled_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
        'cancelled_reason', r.cancelled_reason
      ) order by r.occurred_on, r.created_at, r.id), '[]'::jsonb) into answer
      from (
        select e.id, e.occurred_on, e.competence_on, a.name as account, e.kind, c.name as category, x.name as center,
               e.cents, e.counterparty, e.description, k.number as case_number, e.by_one, e.cancelled_at,
               e.cancelled_reason, e.created_at
        from fin.entries e
        join fin.accounts a on a.id = e.account_id
        left join fin.categories c on c.id = e.category_id
        left join fin.cost_centers x on x.id = e.cost_center_id
        left join cases.cases k on k.id = e.case_id
        where e.org_id = p_org
        order by e.occurred_on, e.created_at, e.id limit p_size + 1 offset p_skip
      ) r;
    when 'contas' then
      select coalesce(jsonb_agg(jsonb_build_object(
        'direction', r.direction, 'bill_status', r.status, 'counterparty', r.counterparty,
        'description', r.description, 'category', r.category, 'case', r.case_number, 'cents', r.cents,
        'paid_cents', r.paid_cents, 'due_on', r.due_on, 'competence_on', r.competence_on, 'paid_on', r.paid_on,
        'closed_reason', r.closed_reason, 'by_one', r.by_one
      ) order by r.due_on, r.created_at, r.id), '[]'::jsonb) into answer
      from (
        select b.id, b.direction, b.status, b.counterparty, b.description, c.name as category, k.number as case_number,
               b.cents, b.paid_cents, b.due_on, b.competence_on, b.paid_on, b.closed_reason, b.by_one, b.created_at
        from fin.bills b
        left join fin.categories c on c.id = b.category_id
        left join cases.cases k on k.id = b.case_id
        where b.org_id = p_org
        order by b.due_on, b.created_at, b.id limit p_size + 1 offset p_skip
      ) r;
    else
      return null;
  end case;
  return answer;
end
$$;
