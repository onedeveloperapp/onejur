-- What is wrong with an entry before it is written (FI-007), as the field a form says it beside, or null: an account of
-- the firm that is not archived; the kind; the cents with the kind's sign (income in, expense out); a category of the
-- firm of the kind's sort (a partner's in or out for partner, none for a transfer, which takes the platform's line); a
-- cost center of the firm; a case of the firm; and a day from the books' first day to today. Shared by every part of
-- the books that writes an entry, by a person or by OneJur.
create or replace function private.finance_entry_problem(
  p_org uuid,
  p_account uuid,
  p_kind text,
  p_cents bigint,
  p_category uuid,
  p_cost_center uuid,
  p_case uuid,
  p_day date
) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when not exists (select 1 from fin.accounts a where a.id = p_account and a.org_id = p_org and a.archived_at is null)
      then 'account'
    when p_kind is null or p_kind not in ('income', 'expense', 'client_money', 'partner', 'transfer') then 'kind'
    when p_cents is null or p_cents = 0 or abs(p_cents) >= 100000000000000
         or (p_kind = 'income' and p_cents < 0) or (p_kind = 'expense' and p_cents > 0) then 'cents'
    when p_kind <> 'transfer' and (p_category is null or not exists (
      select 1 from fin.categories c
      where c.id = p_category and c.org_id = p_org and c.archived_at is null
        and case p_kind
          when 'income' then c.kind = 'income'
          when 'expense' then c.kind = 'expense'
          when 'client_money' then c.kind = 'client_money'
          else c.kind in ('partner_in', 'partner_out')
        end)) then 'category'
    when p_cost_center is not null and not exists (
      select 1 from fin.cost_centers c where c.id = p_cost_center and c.org_id = p_org and c.archived_at is null)
      then 'cost_center'
    when p_case is not null and not exists (select 1 from cases.cases c where c.id = p_case and c.org_id = p_org)
      then 'case'
    when p_day is null or p_day < coalesce(private.finance_opened_on(p_org), p_day)
         or p_day > private.brasilia_today() then 'day'
  end
$$;
