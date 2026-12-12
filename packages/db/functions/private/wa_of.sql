-- A person's phone as a WhatsApp id: digits only, Brazil's 55 before a number written without it (10 or 11 digits);
-- null when it cannot be one.
create or replace function private.wa_of(p_phone text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when d ~ '^[0-9]{10,11}$' then '55' || d
    when d ~ '^55[0-9]{10,11}$' then d
    else null
  end
  from (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as d) x
$$;
