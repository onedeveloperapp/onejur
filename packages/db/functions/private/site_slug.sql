-- Lower case, no accents, the words joined by hyphens, at most 60 characters: the label of a firm's site on the
-- platform's domain, and the address of an article (parity MK-056, MK-059).
create or replace function private.site_slug(p_value text) returns text
language sql immutable set search_path = ''
as $$
  select left(btrim(regexp_replace(
    translate(lower(coalesce(p_value, '')), 'áàâãäåéèêëíìîïóòôõöúùûüçñý', 'aaaaaaeeeeiiiiooooouuuucny'),
    '[^a-z0-9]+', '-', 'g'), '-'), 60)
$$;
