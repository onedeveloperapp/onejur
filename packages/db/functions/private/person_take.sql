-- A person of the firm taken for a case (parity CA-001, CA-027; the product rule that a record the firm already holds is
-- chosen, never typed again, and never erased by a blank): a CPF the firm already has names that person, and what was
-- typed or read only fills what the record lacks; anyone else is a new person. What OneJur read of a document is marked
-- per field (`p_read`: field to {document, kind}) where the value it gave was kept. A person chosen from the firm's
-- own (`id`, parity CA-096: a case opened from their page) is that person, with nothing typed again. Refuses a name or
-- a CPF that is none, and a chosen person the firm does not have. Returns the person.
create or replace function private.person_take(p_org uuid, p_person jsonb, p_read jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v jsonb := coalesce(p_person, '{}'::jsonb);
  v_name text := nullif(btrim(v ->> 'full_name'), '');
  v_cpf text := nullif(regexp_replace(coalesce(v ->> 'cpf', ''), '[^0-9]', '', 'g'), '');
  v_phone text := nullif(regexp_replace(coalesce(v ->> 'phone', ''), '[^0-9]', '', 'g'), '');
  v_postal text := nullif(regexp_replace(coalesce(v ->> 'postal_code', ''), '[^0-9]', '', 'g'), '');
  v_birth date;
  v_read jsonb := '{}'::jsonb;
  v_id uuid;
  f text;
begin
  if nullif(v ->> 'id', '') is not null then
    select p.id into v_id from core.people p
      where p.org_id = p_org and p.id::text = v ->> 'id' for update;
    if v_id is null then
      raise exception 'person_not_found' using errcode = 'P0002';
    end if;
    return v_id;
  end if;
  if v_name is null or char_length(v_name) not between 3 and 160 then
    raise exception 'person_name_invalid' using errcode = '22023';
  end if;
  if v_cpf is not null and not private.cpf_ok(v_cpf) then
    raise exception 'cpf_invalid' using errcode = '22023';
  end if;
  begin
    v_birth := nullif(v ->> 'birth_date', '')::date;
  exception when others then
    raise exception 'birth_date_invalid' using errcode = '22023';
  end;
  if v_birth is not null and (v_birth > current_date or v_birth < date '1900-01-01') then
    raise exception 'birth_date_invalid' using errcode = '22023';
  end if;
  -- Only a mark of a field that came with a value, naming a document of the firm.
  for f in select key from jsonb_each(coalesce(p_read, '{}'::jsonb)) loop
    if f in ('full_name', 'cpf', 'birth_date', 'nationality', 'postal_code', 'street', 'address_number', 'complement',
             'district', 'city', 'uf')
       and nullif(v ->> f, '') is not null
       and exists (select 1 from docs.files x where x.id::text = p_read -> f ->> 'document' and x.org_id = p_org) then
      v_read := v_read || jsonb_build_object(f, jsonb_build_object('document', p_read -> f ->> 'document',
                                                                     'kind', left(coalesce(p_read -> f ->> 'kind', ''), 40)));
    end if;
  end loop;

  if v_cpf is not null then
    select p.id into v_id from core.people p where p.org_id = p_org and p.cpf = v_cpf for update;
  end if;
  if v_id is null then
    insert into core.people (org_id, full_name, cpf, birth_date, nationality, email, phone, postal_code, street,
                             address_number, complement, district, city, uf, read, created_by)
    values (p_org, v_name, v_cpf, v_birth, nullif(btrim(v ->> 'nationality'), ''), nullif(lower(btrim(v ->> 'email')), ''),
            v_phone, v_postal, nullif(btrim(v ->> 'street'), ''), nullif(btrim(v ->> 'address_number'), ''),
            nullif(btrim(v ->> 'complement'), ''), nullif(btrim(v ->> 'district'), ''), nullif(btrim(v ->> 'city'), ''),
            nullif(upper(btrim(v ->> 'uf')), ''), v_read, auth.uid())
    returning id into v_id;
  else
    -- A known person: what was given fills only what the record lacks, and its marks only those fields.
    update core.people p set
      birth_date = coalesce(p.birth_date, v_birth),
      nationality = coalesce(p.nationality, nullif(btrim(v ->> 'nationality'), '')),
      email = coalesce(p.email, nullif(lower(btrim(v ->> 'email')), '')),
      phone = coalesce(p.phone, v_phone),
      postal_code = coalesce(p.postal_code, v_postal),
      street = coalesce(p.street, nullif(btrim(v ->> 'street'), '')),
      address_number = coalesce(p.address_number, nullif(btrim(v ->> 'address_number'), '')),
      complement = coalesce(p.complement, nullif(btrim(v ->> 'complement'), '')),
      district = coalesce(p.district, nullif(btrim(v ->> 'district'), '')),
      city = coalesce(p.city, nullif(btrim(v ->> 'city'), '')),
      uf = coalesce(p.uf, nullif(upper(btrim(v ->> 'uf')), '')),
      read = p.read || (select coalesce(jsonb_object_agg(k, m), '{}'::jsonb) from jsonb_each(v_read) as r(k, m)
                        where (to_jsonb(p) ->> k) is null),
      updated_at = now()
    where p.id = v_id;
  end if;
  return v_id;
end
$$;
