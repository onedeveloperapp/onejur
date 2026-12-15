-- Who reads the firm's numbers (parity TR-051): a sócio, a lawyer or the controladoria, or who decides for a firm with
-- no sócio; at aal2, in their firm. A definer, like private.decides().
create or replace function private.gestao_reads_numbers() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and private.firm() is not null and private.aal_ok()
    and (private.decides()
         or private.firm_function() = any (array['socio', 'advogado', 'controladoria']::core.firm_function[]))
$$;
