-- The monthly rates of a series as the Banco Central gave them (parity TB-067): each month written over, the platform's
-- data every firm's amounts read. Returns how many months.
create or replace function worker.index_rates_saved(p_series text, p_rates jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  insert into ref.index_rates (series, month, rate, read_at)
  select p_series, r.key, (r.value #>> '{}')::numeric, now()
  from jsonb_each(coalesce(p_rates, '{}'::jsonb)) r
  where r.key ~ '^\d{4}-(0[1-9]|1[0-2])$' and jsonb_typeof(r.value) = 'number'
  on conflict (series, month) do update set rate = excluded.rate, read_at = now();
  get diagnostics n = row_count;
  return n;
end
$$;
