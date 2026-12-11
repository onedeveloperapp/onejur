-- What an accepted document says of its person fills what the person's record lacks (parity CA-040; the product rule
-- that a document sent for one purpose fills every record it carries): a CPF (only a valid one no other person of the
-- firm has), the birth date, the nationality and the address, each marked as read from that document. The name is
-- never changed here, and nothing the record already holds is written over. Returns the fields it filled.
create or replace function private.person_fill(p_person uuid, p_values jsonb, p_document uuid, p_kind text)
returns text[]
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p core.people;
  v jsonb := coalesce(p_values, '{}'::jsonb);
  v_cpf text := nullif(regexp_replace(coalesce(v ->> 'cpf', ''), '[^0-9]', '', 'g'), '');
  v_postal text := nullif(regexp_replace(coalesce(v ->> 'postal_code', ''), '[^0-9]', '', 'g'), '');
  v_birth date;
  v_uf text := nullif(upper(btrim(coalesce(v ->> 'uf', ''))), '');
  filled text[] := '{}';
  mark jsonb := jsonb_build_object('document', p_document, 'kind', p_kind);
  f text;
begin
  select * into p from core.people x where x.id = p_person for update;
  if not found or jsonb_typeof(v) <> 'object' then
    return filled;
  end if;
  begin
    v_birth := nullif(v ->> 'birth_date', '')::date;
  exception when others then
    v_birth := null;
  end;
  if p.cpf is null and v_cpf is not null and private.cpf_ok(v_cpf)
     and not exists (select 1 from core.people o where o.org_id = p.org_id and o.cpf = v_cpf) then
    filled := array_append(filled, 'cpf');
  else
    v_cpf := null;
  end if;
  if p.birth_date is null and v_birth is not null and v_birth <= current_date then
    filled := array_append(filled, 'birth_date');
  else
    v_birth := null;
  end if;
  if p.nationality is null and char_length(btrim(coalesce(v ->> 'nationality', ''))) between 3 and 60 then
    filled := array_append(filled, 'nationality');
  end if;
  -- An address enters whole or not at all, and only where the record has none.
  if p.postal_code is null and p.street is null and p.city is null
     and v_postal ~ '^[0-9]{8}$' and char_length(btrim(coalesce(v ->> 'street', ''))) between 2 and 160
     and char_length(btrim(coalesce(v ->> 'city', ''))) between 2 and 120 and coalesce(v_uf, '') ~ '^[A-Z]{2}$' then
    filled := filled || array['postal_code', 'street', 'city', 'uf']
      || array(select x from unnest(array['address_number', 'complement', 'district']) x
               where nullif(btrim(coalesce(v ->> x, '')), '') is not null);
  end if;
  if cardinality(filled) = 0 then
    return filled;
  end if;
  update core.people set
    cpf = coalesce(cpf, v_cpf),
    birth_date = coalesce(birth_date, v_birth),
    nationality = case when 'nationality' = any (filled) then left(btrim(v ->> 'nationality'), 60) else nationality end,
    postal_code = case when 'postal_code' = any (filled) then v_postal else postal_code end,
    street = case when 'street' = any (filled) then left(btrim(v ->> 'street'), 160) else street end,
    address_number = case when 'street' = any (filled) then nullif(left(btrim(coalesce(v ->> 'address_number', '')), 20), '') else address_number end,
    complement = case when 'street' = any (filled) then nullif(left(btrim(coalesce(v ->> 'complement', '')), 120), '') else complement end,
    district = case when 'street' = any (filled) then nullif(left(btrim(coalesce(v ->> 'district', '')), 120), '') else district end,
    city = case when 'city' = any (filled) then left(btrim(v ->> 'city'), 120) else city end,
    uf = case when 'uf' = any (filled) then v_uf else uf end,
    read = read || (select jsonb_object_agg(x, mark) from unnest(filled) x),
    updated_at = now()
  where id = p.id;
  return filled;
end
$$;
