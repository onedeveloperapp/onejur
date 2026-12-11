-- The operator writes the exchange rate the console shows the AI's cost in reais by (parity IA-071), with a note of 8
-- to 500 characters; between 0.5 and 50 reais a dollar. At aal2, audited. Returns changed or unchanged.
create or replace function admin.set_ai_usd_brl(p_rate numeric, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  v_before jsonb := (select s.value from ref.settings s where s.key = 'ai_usd_brl');
  v_rate numeric := round(p_rate, 4);
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if v_rate is null or v_rate < 0.5 or v_rate > 50 then
    raise exception 'rate_invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  if v_before is not null and (v_before #>> '{}')::numeric = v_rate then
    return 'unchanged';
  end if;
  insert into ref.settings (key, value) values ('ai_usd_brl', to_jsonb(v_rate))
  on conflict (key) do update set value = excluded.value;
  perform private.record_audit('admin.ai_usd_brl', null, 'setting', 'ai_usd_brl',
    jsonb_build_object('from', v_before, 'to', v_rate, 'note', note));
  return 'changed';
end
$$;
