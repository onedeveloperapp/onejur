-- Who reads the firm's publications and deadlines (parity TB-031, TB-046): a sócio, an advogado or the controladoria,
-- also in a support visit (which only reads). Returns the firm, or null for anybody else.
create or replace function private.court_reader() returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is not null and private.aal_ok()
                   and private.firm_function() in ('socio', 'advogado', 'controladoria')
              then private.firm() end
$$;
