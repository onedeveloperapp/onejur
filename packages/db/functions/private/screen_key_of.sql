-- The court's screen of a filing system (TJGO:projudi), as ref.screen_systems keys it (projudi-tjgo); null for none.
create or replace function private.screen_key_of(p_key text) returns text
language sql stable security definer set search_path = ''
as $$
  select s.key from ref.screen_systems s where private.filing_system_key(s.court, s.system) = p_key
$$;
