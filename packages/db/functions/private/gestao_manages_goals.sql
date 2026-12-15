-- Who creates, changes, archives and brings back the firm's closing goals (parity TR-056): a sócio or the
-- controladoria, or who decides for a firm with no sócio; at aal2, never in a support visit. A definer.
create or replace function private.gestao_manages_goals() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and private.firm() is not null and private.aal_ok()
    and current_setting('app.visit', true) is distinct from 'on'
    and (private.decides() or private.firm_function() = any (array['socio', 'controladoria']::core.firm_function[]))
$$;
