-- Who makes, changes, archives and exports the firm's segments (parity MK-029): who decides for the firm (a sócio, or
-- who manages the account in a firm with no sócio) or the controladoria, at aal2, never in a support visit. Returns the
-- firm, or null for anybody else. A definer.
create or replace function private.segment_manager() returns uuid
language sql stable security definer set search_path = ''
as $$
  select case
    when auth.uid() is not null and private.aal_ok() and current_setting('app.visit', true) is distinct from 'on'
         and (private.decides() or private.firm_function() = 'controladoria')
      then private.firm()
  end
$$;
