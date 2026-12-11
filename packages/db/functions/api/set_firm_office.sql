-- Who manages the firm account says where the firm is, for the power of attorney (parity ID-022; CPC, art. 105, §§ 2º
-- and 3º, and art. 287): the address whole or none, the professional e-mail and, for a society of lawyers, its
-- registration at the bar and its CNPJ, with the firm's telephone. Saving confirms what OneJur read from the firm's
-- papers (ID-023): the mark and its line leave. Each refusal names its field. On the record with what was given,
-- never the values.
-- Returns changed or unchanged.
drop function if exists api.set_firm_office(text, text, text, text, text, text, text, text, text, text);
create or replace function api.set_firm_office(
  p_postal_code text,
  p_street text,
  p_number text,
  p_complement text,
  p_district text,
  p_city text,
  p_uf text,
  p_email text,
  p_society_uf text,
  p_society_number text,
  p_cnpj text default null,
  p_phone text default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  postal text := nullif(regexp_replace(coalesce(p_postal_code, ''), '\D', '', 'g'), '');
  street text := nullif(btrim(regexp_replace(coalesce(p_street, ''), '\s+', ' ', 'g')), '');
  num text := nullif(btrim(regexp_replace(coalesce(p_number, ''), '\s+', ' ', 'g')), '');
  complement text := nullif(btrim(regexp_replace(coalesce(p_complement, ''), '\s+', ' ', 'g')), '');
  district text := nullif(btrim(regexp_replace(coalesce(p_district, ''), '\s+', ' ', 'g')), '');
  city text := nullif(btrim(regexp_replace(coalesce(p_city, ''), '\s+', ' ', 'g')), '');
  uf text := nullif(upper(btrim(coalesce(p_uf, ''))), '');
  email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  society_uf text := nullif(upper(btrim(coalesce(p_society_uf, ''))), '');
  society_number text := nullif(regexp_replace(coalesce(p_society_number, ''), '\D', '', 'g'), '');
  cnpj text := nullif(regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g'), '');
  phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  before core.firm_profile;
  after core.firm_profile;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if postal is not null and postal !~ '^[0-9]{8}$' then
    raise exception 'postal_code_invalid' using errcode = '22023';
  end if;
  if uf is not null and uf not in ('AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
      'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO') then
    raise exception 'uf_invalid' using errcode = '22023';
  end if;
  if (postal is null) <> (street is null) or (postal is null) <> (city is null) or (postal is null) <> (uf is null)
     or (postal is null and (num is not null or complement is not null or district is not null)) then
    raise exception 'address_incomplete' using errcode = '22023';
  end if;
  if email is not null and (char_length(email) > 160 or email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'email_invalid' using errcode = '22023';
  end if;
  if (society_uf is null) <> (society_number is null)
     or (society_uf is not null and society_uf not in ('AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG',
       'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'))
     or char_length(coalesce(society_number, '')) > 10 then
    raise exception 'society_incomplete' using errcode = '22023';
  end if;
  if cnpj is not null and cnpj !~ '^[0-9]{14}$' then
    raise exception 'cnpj_invalid' using errcode = '22023';
  end if;
  if phone is not null and phone !~ '^[0-9]{10,11}$' then
    raise exception 'phone_invalid' using errcode = '22023';
  end if;
  select * into before from core.firm_profile fp where fp.org_id = firm for update;
  if before.org_id is null and num_nonnulls(postal, email, society_uf, cnpj, phone) = 0 then
    return 'unchanged';
  end if;
  begin
    insert into core.firm_profile (org_id, postal_code, street, number, complement, district, city, uf, email,
      society_uf, society_number, cnpj, phone)
    values (firm, postal, street, num, complement, district, city, uf, email, society_uf, society_number, cnpj, phone)
    on conflict (org_id) do update set
      postal_code = excluded.postal_code, street = excluded.street, number = excluded.number,
      complement = excluded.complement, district = excluded.district, city = excluded.city, uf = excluded.uf,
      email = excluded.email, society_uf = excluded.society_uf, society_number = excluded.society_number,
      cnpj = excluded.cnpj, phone = excluded.phone, read = null, updated_at = now()
    where core.firm_profile.read is not null or (core.firm_profile.postal_code, core.firm_profile.street, core.firm_profile.number,
        core.firm_profile.complement, core.firm_profile.district, core.firm_profile.city, core.firm_profile.uf,
        core.firm_profile.email, core.firm_profile.society_uf, core.firm_profile.society_number,
        core.firm_profile.cnpj, core.firm_profile.phone)
      is distinct from (excluded.postal_code, excluded.street, excluded.number, excluded.complement,
        excluded.district, excluded.city, excluded.uf, excluded.email, excluded.society_uf, excluded.society_number,
        excluded.cnpj, excluded.phone)
    returning * into after;
  exception when check_violation then
    raise exception 'office_invalid' using errcode = '22023';
  end;
  if after.org_id is null then
    return 'unchanged';
  end if;
  if before.read is not null then
    perform private.attention_close('core.office_confirm', firm, 'firm_office', firm::text);
  end if;
  perform private.record_audit('core.firm_office_set', firm, 'firm', firm::text, jsonb_build_object(
    'address', postal is not null, 'email', email is not null, 'society', society_uf is not null,
    'cnpj', cnpj is not null, 'phone', phone is not null, 'confirmed', before.read is not null));
  return 'changed';
end
$$;
