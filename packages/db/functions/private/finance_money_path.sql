-- The path a case's released money takes (FI-053; the owner, 2026-11-10): the case's own choice, else the firm's, else
-- the firm's account; the court paying the client straight ('direct') only where it was chosen and the lawsuit's court
-- accepts it (ref.court_payment_paths). Answers the path, whose choice it was ('case', 'firm' or 'default') and whether
-- the court accepts the direct one.
create or replace function private.finance_money_path(
  p_case uuid, p_lawsuit uuid default null, out path text, out chosen_by text, out court_accepts boolean)
language sql stable security definer set search_path = ''
as $$
  select case when coalesce(cf.money_path, s.money_path, 'firm') = 'direct' and coalesce(cp.direct, false)
              then 'direct' else 'firm' end,
         case when cf.money_path is not null then 'case' when s.org_id is not null then 'firm' else 'default' end,
         coalesce(cp.direct, false)
  from cases.cases c
  left join fin.case_finance cf on cf.case_id = c.id
  left join fin.firm_settings s on s.org_id = c.org_id
  left join ref.court_payment_paths cp on cp.court = (
    select l.court from lawsuits.lawsuits l
    where l.case_id = c.id and (p_lawsuit is null or l.id = p_lawsuit)
    order by l.id = p_lawsuit desc nulls last, l.created_at
    limit 1)
  where c.id = p_case
$$;
