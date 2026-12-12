-- Who decides for the firm over a person's data (parity CA-098): who manages the firm account or a sócio, in a session
-- with the second factor, never in a support visit.
create or replace function private.firm_decider() returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and private.firm() is not null and private.aal_ok()
    and current_setting('app.visit', true) is distinct from 'on'
    and (private.firm_role() in ('owner', 'admin') or private.firm_function() = 'socio')
$$;
