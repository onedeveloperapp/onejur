-- The 27 units of the federation, as the bar and the IBGE write them: the Radar takes a reading only when it covers
-- every one of them.
create or replace function private.radar_ufs() returns text[]
language sql immutable set search_path = ''
as $$
  select array['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI',
               'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
$$;
