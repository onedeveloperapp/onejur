-- The operator's console of AI and the cost per firm (parity IA-071 to IA-073): read and written at aal2 through admin
-- alone; the worker reports the keys it holds when it starts and closes the quota lines of a month that ended.
grant execute on function
  admin.ai_spend(int),
  admin.firm_ai_month(uuid),
  admin.ai_console(),
  admin.set_ai_usd_brl(numeric, text),
  admin.set_ai_price(text, numeric, numeric, numeric, numeric, text, text)
to operator;
grant execute on function
  worker.ai_provider_keys(jsonb),
  worker.ai_quota_lines()
to app_worker;
