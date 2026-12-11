-- What a new output schema lost of an old one (parity IA-029; the lesson of 0294: a version that dropped a key the
-- code reads failed only after the deploy): every key the old one requires that the new one does not require with the
-- same type (and, for a closed list, only values of the old list), at any depth of objects and of arrays of objects,
-- as paths ("dados_lidos.cpf", "trechos[].voo"). Empty when the new one keeps the contract; a key added, or one the old
-- one did not require, is free.
create or replace function private.schema_lost(p_old jsonb, p_new jsonb, p_path text default '')
returns text[]
language plpgsql immutable set search_path = ''
as $$
declare
  v_key text;
  v_old jsonb;
  v_new jsonb;
  v_lost text[] := '{}';
begin
  if p_old is null or jsonb_typeof(p_old) <> 'object' then
    return v_lost;
  end if;
  for v_key in select jsonb_array_elements_text(coalesce(p_old -> 'required', '[]'::jsonb)) loop
    v_old := p_old -> 'properties' -> v_key;
    v_new := p_new -> 'properties' -> v_key;
    if p_new is null or not coalesce(p_new -> 'required', '[]'::jsonb) ? v_key or v_new is null
       or (v_old -> 'type') is distinct from (v_new -> 'type')
       or (v_old ? 'enum' and not coalesce((v_new -> 'enum') <@ (v_old -> 'enum'), false)) then
      v_lost := v_lost || (p_path || v_key);
    elsif v_old ->> 'type' = 'object' then
      v_lost := v_lost || private.schema_lost(v_old, v_new, p_path || v_key || '.');
    elsif v_old ->> 'type' = 'array' and v_old -> 'items' ->> 'type' = 'object' then
      v_lost := v_lost || private.schema_lost(v_old -> 'items', v_new -> 'items', p_path || v_key || '[].');
    end if;
  end loop;
  return v_lost;
end
$$;
