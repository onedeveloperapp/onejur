-- Who reads the control of the cases and the closing goals (parity TR-054, TR-056): a sócio, the controladoria, or who
-- manages the firm account; at aal2, in their firm. A definer, like private.decides().
create or replace function private.gestao_reads_control() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and private.firm() is not null and private.aal_ok()
    and (private.decides()
         or private.firm_function() = any (array['socio', 'controladoria']::core.firm_function[])
         or private.firm_role() = any (array['owner', 'admin']::core.firm_role[]))
$$;
