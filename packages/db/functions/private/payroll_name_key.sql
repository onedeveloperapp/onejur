-- A name as the payroll compares it with the Time (parity TR-065): no accents, no case, single spaces.
create or replace function private.payroll_name_key(p_name text) returns text
language sql immutable set search_path = ''
as $$
  select lower(regexp_replace(btrim(translate(coalesce(p_name, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),
    '\s+', ' ', 'g'))
$$;
