-- The trigger of every table a fact of the setups reads (private.setup_owed): it refreshes the firm the row was of
-- and, when a row moved, the firm it is of now. A registration at the bar and a person's own settings have no firm on
-- their row: the person's membership names it. A partner or a lawyer who stops being one stops signing for the firm.
create or replace function private.setup_changed() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old uuid;
  v_new uuid;
begin
  if tg_table_name in ('bar_registrations', 'person_settings') then
    if tg_op <> 'INSERT' then
      select m.org_id into v_old from core.memberships m where m.user_id = old.user_id;
    end if;
    if tg_op <> 'DELETE' then
      select m.org_id into v_new from core.memberships m where m.user_id = new.user_id;
    end if;
  else
    if tg_op <> 'INSERT' then
      v_old := old.org_id;
    end if;
    if tg_op <> 'DELETE' then
      v_new := new.org_id;
    end if;
  end if;
  -- Nested: PL/pgSQL resolves every field of a condition, and only memberships has a function.
  if tg_table_name = 'memberships' and tg_op = 'UPDATE' then
    if new.firm_function not in ('socio', 'advogado') and old.firm_function in ('socio', 'advogado') then
      delete from core.firm_signers s where s.org_id = new.org_id and s.user_id = new.user_id;
    end if;
  end if;
  perform private.setup_refresh(v_old);
  if v_new is distinct from v_old then
    perform private.setup_refresh(v_new);
  end if;
  return null;
end
$$;
