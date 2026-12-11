-- What a firm uses of its tier (parity ID-054): every person of the firm reads its measures and "Consumo da faixa";
-- the worker measures every firm once a day.
grant select on billing.usage_days to authenticated;
grant execute on function api.usage_view() to authenticated;
grant execute on function worker.usage_day() to app_worker;
