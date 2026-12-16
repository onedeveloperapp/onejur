-- Whether the firm of the person signed in runs on its simulators (the user, 2026-12-16), for a command that picks a
-- vendor or its stand-in before it writes (the firm's Google calendar). The firm comes from the session alone.
create or replace function api.firm_stand_ins() returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.firm_stand_ins(private.firm())
$$;
