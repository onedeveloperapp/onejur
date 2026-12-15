-- What OneJur reads on the 25th to close the month before (fin.close_months; FI-072): every firm whose books were open
-- on the month's last day, with the books' first day, whether a closing of the month exists (closed now, or closed and
-- reopened by a person, which OneJur never closes again) and the month's list. The rule fechamento-do-mes-v1 decides
-- in the worker which close.
create or replace function worker.finance_close_candidates(p_month date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'org_id', s.org_id,
      'opened_on', s.opened_on,
      'touched', exists (select 1 from fin.closings c where c.org_id = s.org_id
                           and c.month = date_trunc('month', p_month)::date),
      'check', private.finance_month_check(s.org_id, date_trunc('month', p_month)::date))
    order by s.org_id), '[]'::jsonb)
  from fin.firm_settings s
  where s.opened_on is not null
    and s.opened_on <= (date_trunc('month', p_month) + interval '1 month - 1 day')::date
$$;
