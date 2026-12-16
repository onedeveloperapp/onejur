-- Words as two records of a place or a trade compare them (parity MK-029: "São Paulo" and "sao  paulo" are one city):
-- no accents, no case, single spaces, no spaces at the ends.
create or replace function private.plain_words(p_words text) returns text
language sql immutable set search_path = ''
as $$
  select lower(regexp_replace(btrim(translate(coalesce(p_words, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),
    '\s+', ' ', 'g'))
$$;
