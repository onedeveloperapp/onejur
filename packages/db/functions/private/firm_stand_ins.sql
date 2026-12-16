-- Whether a firm runs on the simulators (the user, 2026-12-16): the operator's switch in the firm's dossier
-- (core.firms.stand_ins_since). The database keeps the switch; production never honours it, which only the
-- process knows (apps/web/src/infra/stand-in.ts). False for a firm with no switch on, or none at all.
create or replace function private.firm_stand_ins(p_org uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from core.firms f where f.id = p_org and f.stand_ins_since is not null)
$$;
