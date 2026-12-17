-- Brings a firm's setup up to its facts (private.setup_owed), in the transaction of the write that changed one: the
-- lines of what waits (ops.attention) of the setups' kinds open and close, and core.firm_setup keeps when each step of
-- the firm became done (a step owed again loses its row). Called by the triggers of the tables the facts read
-- (private.setup_changed); a firm gone, or going in the same statement, is left alone.
create or replace function private.setup_refresh(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  -- The steps of the firm's setup that a fact decides, in the order of the setup; later phases add theirs.
  v_steps constant text[] := array['assina', 'escritorio', 'operacao', 'equipe', 'protocolo', 'perfil',
    'roteiros', 'assinatura', 'canais'];
  v_kinds constant text[] := array['core.setup_signer', 'core.setup_office', 'core.setup_operation',
    'core.setup_team', 'core.setup_filing', 'core.setup_personality', 'core.setup_area_scripts',
    'core.setup_signature', 'core.setup_channel', 'core.my_whatsapp', 'core.my_bar', 'core.my_filing'];
  v_owed text[];
begin
  if p_org is null or not exists (select 1 from core.firms f where f.id = p_org) then
    return;
  end if;
  with owed as materialized (select * from private.setup_owed(p_org)),
  gone as (
    delete from ops.attention a
    where a.org_id = p_org and a.kind = any (v_kinds)
      and not exists (
        select 1 from owed o
        where o.kind = a.kind and o.subject_type = a.subject_type and o.subject_id = a.subject_id
      )
  )
  insert into ops.attention (org_id, kind, subject_type, subject_id, for_user, for_functions, module_key, since,
                             shows_from)
  select p_org, o.kind, o.subject_type, o.subject_id, o.for_user, k.for_functions, k.module_key, o.since, o.shows_from
  from owed o
  join ref.attention_kinds k on k.kind = o.kind
  on conflict (org_id, kind, subject_type, subject_id) do update
  set for_user = excluded.for_user, shows_from = excluded.shows_from
  where (ops.attention.for_user, ops.attention.shows_from) is distinct from (excluded.for_user, excluded.shows_from);

  select coalesce(array_agg(o.subject_id), '{}') into v_owed
  from private.setup_owed(p_org) o
  where o.subject_type = 'setup_step';
  delete from core.firm_setup s where s.org_id = p_org and s.step = any (v_owed);
  insert into core.firm_setup (org_id, step)
  select p_org, s from unnest(v_steps) s where not s = any (v_owed)
  on conflict (org_id, step) do nothing;
end
$$;
