-- A text as the list of who sells marketing reads it (parity MK-037): lower case, no accent, every run of what is not
-- a letter or a digit one space, trimmed. "Meta Platforms Ireland" and "META PLATFORMS, IRELAND" read the same.
create or replace function private.marketing_plain(p_text text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p_text, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
    '[^a-z0-9]+', ' ', 'g'))
$$;
