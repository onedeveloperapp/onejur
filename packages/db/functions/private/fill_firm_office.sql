-- What a paper of the firm says of the firm, written in its record where the record has nothing (parity ID-023): the
-- address whole and only where the firm has none, the e-mail, the society's registration at the bar, its CNPJ and the
-- firm's telephone each only where it is empty. Never over what a person gave. p_office is what the reading's rule
-- kept (@onejur/rules/reading), p_source what the paper is (letterhead, document). What was written stays marked as
-- read (core.firm_profile.read) until a person confirms it or saves the form: the line core.office_confirm waits for
-- who manages the firm. Never what a person did: the worker calls it. On the record with the fields, never the values.
-- Returns the fields written.
create or replace function private.fill_firm_office(p_org uuid, p_office jsonb, p_source text) returns text[]
language plpgsql volatile security definer set search_path = ''
as $$
declare
  cur core.firm_profile;
  v_office jsonb := case when jsonb_typeof(p_office) = 'object' then p_office else '{}'::jsonb end;
  v_fields text[] := '{}';
begin
  if p_source is null or p_source not in ('letterhead', 'document') then
    raise exception 'source_unknown' using errcode = '22023';
  end if;
  if not exists (select 1 from core.firms f where f.id = p_org) then
    return v_fields;
  end if;
  select * into cur from core.firm_profile fp where fp.org_id = p_org for update;

  if cur.postal_code is null and v_office ->> 'postal_code' is not null and v_office ->> 'street' is not null
     and v_office ->> 'city' is not null and v_office ->> 'uf' is not null then
    cur.postal_code := v_office ->> 'postal_code';
    cur.street := v_office ->> 'street';
    cur.number := v_office ->> 'address_number';
    cur.complement := v_office ->> 'complement';
    cur.district := v_office ->> 'district';
    cur.city := v_office ->> 'city';
    cur.uf := v_office ->> 'uf';
    v_fields := array_append(v_fields, 'address');
  end if;
  if cur.email is null and v_office ->> 'email' is not null then
    cur.email := lower(v_office ->> 'email');
    v_fields := array_append(v_fields, 'email');
  end if;
  if cur.phone is null and v_office ->> 'phone' is not null then
    cur.phone := v_office ->> 'phone';
    v_fields := array_append(v_fields, 'phone');
  end if;
  if cur.society_uf is null and v_office ->> 'society_uf' is not null and v_office ->> 'society_number' is not null then
    cur.society_uf := v_office ->> 'society_uf';
    cur.society_number := v_office ->> 'society_number';
    v_fields := array_append(v_fields, 'society');
  end if;
  if cur.cnpj is null and v_office ->> 'cnpj' is not null then
    cur.cnpj := v_office ->> 'cnpj';
    v_fields := array_append(v_fields, 'cnpj');
  end if;
  if cardinality(v_fields) = 0 then
    return v_fields;
  end if;

  -- What the form would refuse is left for the person, never an error of the reading.
  begin
    insert into core.firm_profile as t (org_id, postal_code, street, number, complement, district, city, uf, email,
      phone, society_uf, society_number, cnpj, read)
    values (p_org, cur.postal_code, cur.street, cur.number, cur.complement, cur.district, cur.city, cur.uf, cur.email,
      cur.phone, cur.society_uf, cur.society_number, cur.cnpj,
      jsonb_build_object('source', p_source, 'at', now(), 'fields', to_jsonb(v_fields)))
    on conflict (org_id) do update set
      postal_code = excluded.postal_code, street = excluded.street, number = excluded.number,
      complement = excluded.complement, district = excluded.district, city = excluded.city, uf = excluded.uf,
      email = excluded.email, phone = excluded.phone, society_uf = excluded.society_uf,
      society_number = excluded.society_number, cnpj = excluded.cnpj,
      read = jsonb_set(excluded.read, '{fields}', (
        select coalesce(jsonb_agg(distinct e.field), '[]'::jsonb)
        from jsonb_array_elements_text(coalesce(t.read -> 'fields', '[]'::jsonb) || (excluded.read -> 'fields'))
          as e(field))),
      updated_at = now();
  exception when check_violation then
    return '{}';
  end;
  perform private.attention_open('core.office_confirm', p_org, 'firm_office', p_org::text);
  perform private.record_work('core.office_read', p_org, null, 'firm', p_org::text);
  perform private.record_audit('core.firm_office_read', p_org, 'firm', p_org::text,
    jsonb_build_object('source', p_source, 'fields', to_jsonb(v_fields)));
  return v_fields;
end
$$;
