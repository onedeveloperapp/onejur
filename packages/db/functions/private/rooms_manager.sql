-- Whether who reads manages the firm's rooms (parity AT-055): who manages the firm account or a sócio, at aal2, never in
-- a support visit.
create or replace function private.rooms_manager() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and private.firm() is not null and private.aal_ok()
    and current_setting('app.visit', true) is distinct from 'on'
    and (private.firm_role() in ('owner', 'admin') or private.firm_function() = 'socio')
$$;
