-- The operator writes one model's prices (parity IA-007, IA-073; rule 4: prices are data, written by the operator's
-- command, never by a browser): dollars per million tokens of input and output, and of the cache's read and write
-- (none: Anthropic's rule, a tenth of the input and a quarter more), with the page they were read on; the day it was
-- read is today. A dearer price above a long context and the dated changes stay as they were. A note of 8 to 500
-- characters. At aal2, audited. Returns changed or unchanged.
create or replace function admin.set_ai_price(
  p_model text,
  p_in numeric,
  p_out numeric,
  p_cache_read numeric,
  p_cache_write numeric,
  p_source text,
  p_note text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  source text := btrim(coalesce(p_source, ''));
  v_all jsonb;
  v_before jsonb;
  v_after jsonb;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_model is null or p_model !~ '^[a-z0-9][a-z0-9.-]{1,60}$' then
    raise exception 'model_invalid' using errcode = '22023';
  end if;
  if p_in is null or p_out is null or p_in < 0 or p_out < 0 or p_in > 1000 or p_out > 1000
     or coalesce(p_cache_read, 0) < 0 or coalesce(p_cache_write, 0) < 0
     or coalesce(p_cache_read, 0) > 1000 or coalesce(p_cache_write, 0) > 1000 then
    raise exception 'price_invalid' using errcode = '22023';
  end if;
  if (source !~ '^https://[^\s]{4,}$' or length(source) > 300) then
    raise exception 'source_invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select s.value into v_all from ref.settings s where s.key = 'ai_prices' for update;
  v_all := coalesce(v_all, '{"models": {}}'::jsonb);
  v_before := v_all -> 'models' -> p_model;
  v_after := coalesce(v_before, '{}'::jsonb) - 'cacheRead' - 'cacheWrite'
    || jsonb_build_object('in', p_in, 'out', p_out, 'source', source, 'checkedOn', private.brasilia_today())
    || jsonb_strip_nulls(jsonb_build_object('cacheRead', p_cache_read, 'cacheWrite', p_cache_write));
  if v_before is not null and (v_before - 'checkedOn') = (v_after - 'checkedOn') then
    return 'unchanged';
  end if;
  update ref.settings set value = jsonb_set(v_all, array['models', p_model], v_after) where key = 'ai_prices';
  if not found then
    insert into ref.settings (key, value) values ('ai_prices', jsonb_set(v_all, array['models', p_model], v_after));
  end if;
  perform private.record_audit('admin.ai_price', null, 'model', p_model,
    jsonb_build_object('from', v_before, 'to', v_after, 'note', note));
  return 'changed';
end
$$;
