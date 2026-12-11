-- What a call cost, in micros of a dollar, from the prices as data (ref.settings ai_prices; rule 4; parity IA-007): per
-- model, dollars per million tokens of input, output, cache read and cache write, a dearer price above a long context,
-- and dated changes (the price in force on the day of the call). A token at $1 a million is one micro. Null when the
-- model has no price: the cost is unknown, never zero.
create or replace function private.ai_cost(
  p_model text,
  p_in bigint,
  p_out bigint,
  p_cache_read bigint,
  p_cache_write bigint,
  p_at timestamptz default now()
) returns bigint
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_price jsonb := (select s.value -> 'models' -> p_model from ref.settings s where s.key = 'ai_prices');
  v_change jsonb;
  v_long jsonb;
  v_in numeric;
  v_out numeric;
  v_read numeric;
  v_write numeric;
begin
  if v_price is null or jsonb_typeof(v_price) <> 'object' then
    return null;
  end if;
  -- The latest change already in force on the day of the call.
  select c into v_change
  from jsonb_array_elements(coalesce(v_price -> 'changes', '[]'::jsonb)) c
  where (c ->> 'from')::date <= (p_at at time zone 'America/Sao_Paulo')::date
  order by (c ->> 'from')::date desc
  limit 1;
  v_price := v_price || coalesce(v_change - 'from', '{}'::jsonb);
  v_in := (v_price ->> 'in')::numeric;
  v_out := (v_price ->> 'out')::numeric;
  if v_in is null or v_out is null then
    return null;
  end if;
  -- The cache's prices, where the book gives none, by Anthropic's rule: a read is a tenth of the input, a write of five
  -- minutes a quarter more.
  v_read := coalesce((v_price ->> 'cacheRead')::numeric, v_in * 0.1);
  v_write := coalesce((v_price ->> 'cacheWrite')::numeric, v_in * 1.25);
  v_long := v_price -> 'longContext';
  if v_long is not null and coalesce(p_in, 0) + coalesce(p_cache_read, 0) + coalesce(p_cache_write, 0)
      > coalesce((v_long ->> 'aboveTokensIn')::bigint, 9223372036854775807) then
    v_read := v_read * (v_long ->> 'in')::numeric / v_in;
    v_write := v_write * (v_long ->> 'in')::numeric / v_in;
    v_in := (v_long ->> 'in')::numeric;
    v_out := (v_long ->> 'out')::numeric;
  end if;
  return round(
    coalesce(p_in, 0) * v_in + coalesce(p_out, 0) * v_out + coalesce(p_cache_read, 0) * v_read
      + coalesce(p_cache_write, 0) * v_write
  )::bigint;
end
$$;
