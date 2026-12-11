-- Who signs what OneJur prepares for the firm (the actions and the pieces), chosen by a partner or by who manages the
-- firm account (docs/PLANO.md 1.2): a partner or a lawyer of the firm, with a registration at the bar to sign. On the
-- record with who. Returns changed or unchanged.
create or replace function api.set_signer(p_person uuid, p_signs boolean) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  uid uuid := auth.uid();
  fn core.firm_function;
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if not (mine in ('owner', 'admin') or private.firm_function() = 'socio') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_signs is null then
    raise exception 'signer_invalid' using errcode = '22023';
  end if;
  select m.firm_function into fn from core.memberships m where m.user_id = p_person and m.org_id = firm;
  if fn is null then
    raise exception 'not_member' using errcode = '22023';
  end if;
  if p_signs then
    if fn not in ('socio', 'advogado') then
      raise exception 'not_lawyer' using errcode = '22023';
    end if;
    if not exists (select 1 from core.bar_registrations b where b.user_id = p_person) then
      raise exception 'no_registration' using errcode = '22023';
    end if;
    insert into core.firm_signers (org_id, user_id, chosen_by) values (firm, p_person, uid)
    on conflict (org_id, user_id) do nothing;
  else
    delete from core.firm_signers s where s.org_id = firm and s.user_id = p_person;
  end if;
  if not found then
    return 'unchanged';
  end if;
  perform private.record_audit(case when p_signs then 'core.signer_set' else 'core.signer_unset' end, firm,
    'person', p_person::text, '{}'::jsonb);
  return 'changed';
end
$$;
