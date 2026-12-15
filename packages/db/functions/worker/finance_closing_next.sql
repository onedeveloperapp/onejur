-- The next run of OneJur's closing (fin.close_months), as the rule fechamento-do-mes-v1 says it (the 25th at 9h of
-- Brasília): a run that came late (the worker stopped) still lands the next one on the 25th, never a month later than
-- the day it ran.
create or replace function worker.finance_closing_next(p_next timestamptz) returns void
language sql volatile security definer set search_path = ''
as $$
  update ops.schedules set next_run = p_next
  where kind = 'fin.close_months' and p_next > now() and next_run is distinct from p_next
$$;
