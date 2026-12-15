-- The management report of a month (FI-067 to FI-072), to who reads the books, in one read, computed on reading on
-- purpose (the reports are rare): the month's sums (the income statement by competence, the cash flow by the direct
-- method, the cost centers and the partners) beside the month before and the same month a year before; the month's
-- list for its closing and its closing, if any (by a person or by OneJur, reopened with its reason, and how many entries
-- OneJur's statements brought into it after it closed); and its budget against what came. Managerial, never the
-- accounting nor the Livro Caixa: OneJur calculates no tax. Today and the books' first day come with it, so the page
-- decides what a person may do by the same day as the database. Null with the books closed or below the level that
-- reads them.
drop function if exists api.fin_report(date);
create or replace function api.fin_report(p_month date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  first date := date_trunc('month', coalesce(p_month, private.brasilia_today()))::date;
  opened date;
  c fin.closings;
begin
  if firm is null or not private.aal_ok() or not private.finance_reads() then
    return null;
  end if;
  opened := private.finance_opened_on(firm);
  if opened is null then
    return null;
  end if;
  select * into c from fin.closings x where x.org_id = firm and x.month = first;
  return jsonb_build_object(
    'month', first,
    'today', private.brasilia_today(),
    'opened_on', opened,
    'current', private.finance_month_lines(firm, first),
    'previous', private.finance_month_lines(firm, (first - interval '1 month')::date),
    'last_year', private.finance_month_lines(firm, (first - interval '1 year')::date),
    'closing', case when c.org_id is null then null else jsonb_build_object(
      'closed_at', c.closed_at,
      'by_one', c.by_one,
      'closed_by', (select p.display_name from core.profiles p where p.id = c.closed_by),
      'reopened_at', c.reopened_at,
      'reopened_by', (select p.display_name from core.profiles p where p.id = c.reopened_by),
      'reopen_reason', c.reopen_reason,
      'changed_after', case when c.reopened_at is null then (
        select count(*)::int from fin.entries e
        where e.org_id = firm and e.created_at > c.closed_at
          and (date_trunc('month', e.occurred_on)::date = first or e.competence_on = first)) else 0 end) end,
    'check', private.finance_month_check(firm, first),
    'budget', private.finance_budget_lines(firm, first));
end
$$;
