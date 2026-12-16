-- Whether the firm of a piece of work runs on the simulators (the user, 2026-12-16), read by the worker before it picks
-- a vendor or its stand-in (apps/web/src/infra/stand-in.ts): the operator's switch, never honoured in production.
create or replace function worker.firm_stand_ins(p_org uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.firm_stand_ins(p_org)
$$;
