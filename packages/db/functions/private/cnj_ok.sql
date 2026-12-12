-- Whether twenty digits are a lawsuit's unique number by its check digits (Resolução CNJ 65/2008, Annex VIII: the
-- whole number with DD moved to the end, modulo 97, is 1). The same rule as parseCnj of @onejur/rules/cnj.
create or replace function private.cnj_ok(p_cnj text) returns boolean
language sql immutable set search_path = ''
as $$
  select p_cnj ~ '^[0-9]{20}$'
    and (substr(p_cnj, 1, 7) || substr(p_cnj, 10, 11) || substr(p_cnj, 8, 2))::numeric % 97 = 1
$$;
