-- Whether a firm crossed 80% of the AI its plan includes in the month (parity IA-072, IA-A01; D7): opens the line of
-- attention ai.quota_high for the month, for who manages the firm. Called by the step
-- that sums a run's cost into the firm's day (worker.ai_finish), so the line opens in the transaction of the call that
-- crossed it; with no quota there is no line. Returns the share used, in percent, or null with no quota.
create or replace function private.ai_quota_check(p_org uuid)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_share int := private.ai_quota_share(p_org);
begin
  if v_share >= 80 then
    perform private.attention_open('ai.quota_high', p_org, 'month',
      to_char(date_trunc('month', private.brasilia_today()), 'YYYY-MM'));
  end if;
  return v_share;
end
$$;
