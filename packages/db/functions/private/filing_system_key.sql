-- The key of a court's system a lawyer chooses a way for (parity TB-087): the court and the system ("TJGO:projudi").
create or replace function private.filing_system_key(p_court text, p_system text) returns text
language sql immutable set search_path = ''
as $$
  select p_court || ':' || p_system
$$;
