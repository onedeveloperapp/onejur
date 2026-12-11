-- Who pays, as the provider needs it (parity ID-049): saved by who manages the firm, at aal2. The digits only (the
-- masks are the form's); a new document forgets the provider's customer, so the next checkout finds or makes the one
-- of that document. Returns saved or unchanged.
create or replace function api.save_billing_profile(
  p_name text,
  p_document text,
  p_email text,
  p_postal_code text default null,
  p_address_number text default null,
  p_phone text default null
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.billing_manager();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_document text := regexp_replace(coalesce(p_document, ''), '\D', '', 'g');
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_postal text := nullif(regexp_replace(coalesce(p_postal_code, ''), '\D', '', 'g'), '');
  v_number text := nullif(btrim(coalesce(p_address_number, '')), '');
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  before billing.billing_profiles;
begin
  if char_length(v_name) not between 2 and 120 then
    raise exception 'name_invalid' using errcode = '22023';
  end if;
  if v_document !~ '^([0-9]{11}|[0-9]{14})$' then
    raise exception 'document_invalid' using errcode = '22023';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'email_invalid' using errcode = '22023';
  end if;
  if v_postal is not null and v_postal !~ '^[0-9]{8}$' then
    raise exception 'postal_code_invalid' using errcode = '22023';
  end if;
  if v_number is not null and char_length(v_number) > 20 then
    raise exception 'number_invalid' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^[0-9]{10,11}$' then
    raise exception 'phone_invalid' using errcode = '22023';
  end if;
  select * into before from billing.billing_profiles b where b.org_id = firm for update;
  if before.org_id is not null
     and (before.name, before.document, before.email, before.postal_code, before.address_number, before.phone)
         is not distinct from (v_name, v_document, v_email, v_postal, v_number, v_phone) then
    return 'unchanged';
  end if;
  insert into billing.billing_profiles (org_id, name, document, email, postal_code, address_number, phone, updated_by)
  values (firm, v_name, v_document, v_email, v_postal, v_number, v_phone, auth.uid())
  on conflict (org_id) do update
  set name = excluded.name, document = excluded.document, email = excluded.email, postal_code = excluded.postal_code,
      address_number = excluded.address_number, phone = excluded.phone, updated_by = excluded.updated_by,
      updated_at = now(),
      provider = case when billing.billing_profiles.document = excluded.document then billing.billing_profiles.provider end,
      provider_customer_id = case when billing.billing_profiles.document = excluded.document
                                  then billing.billing_profiles.provider_customer_id end;
  perform private.record_audit('billing.profile_saved', firm, 'firm', firm::text,
    jsonb_build_object('document_changed', before.org_id is not null and before.document <> v_document));
  return 'saved';
end
$$;
