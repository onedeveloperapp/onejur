-- How many rows the books' sheets of the whole portfolio hold (FI-076), by the same filters their pages read
-- (private.finance_portfolio_rows): every entry and every bill of the firm, the cancelled ones too.
create or replace function private.finance_portfolio_counts(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'lancamentos', (select count(*) from fin.entries e where e.org_id = p_org),
    'contas', (select count(*) from fin.bills b where b.org_id = p_org))
$$;
