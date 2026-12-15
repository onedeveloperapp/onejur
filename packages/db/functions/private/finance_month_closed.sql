-- Whether the month of a day is closed in a firm's books (FI-072): a closed month refuses a person's entry and
-- cancellation; OneJur's entries from a statement still come in, and the report says how many came after it closed.
create or replace function private.finance_month_closed(p_org uuid, p_day date) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from fin.closings c
    where c.org_id = p_org and c.month = date_trunc('month', p_day)::date and c.reopened_at is null)
$$;
