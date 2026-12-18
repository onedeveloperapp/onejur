-- What OneJur derives of a planned lawsuit (parity TB-017 to TB-019), in the transaction that wrote it: the court's
-- system for its court, kind and comarca today (a comarca's own change first, TB-A04; one a person named stays while
-- the court has it), named as OneJur's and approved at once where the firm leaves the decision court_system to
-- OneJur, else by a person (a new system asks again; TB-113); the
-- unit, when its comarca has only one of its kind and no person gave one; for a case of an area, the class and the
-- subject a lawyer confirmed for its area, type of case and kind, or OneJur's proposal asked of the worker. Opens and
-- closes what waits for a person, and asks the client the contact the system's screen asks (TB-081). A system with no
-- screen in ref.screen_systems gets one (private.screen_system_ensure).
create or replace function private.lawsuit_derive(p_lawsuit uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
  c cases.cases;
  v_system text;
  v_unit text;
  t filing.case_type_filings;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit for update;
  if not found or l.status <> 'planned' then
    return;
  end if;
  select * into c from cases.cases x where x.id = l.case_id;
  if l.system_by = 'person' and l.system is not null
     and (exists (select 1 from ref.court_systems s where s.court = l.court and s.system = l.system)
          or exists (select 1 from ref.court_system_comarcas s where s.court = l.court and s.system = l.system)) then
    v_system := l.system;
  else
    v_system := private.court_system_on(l.court, coalesce(l.kind, 'juizado'), l.comarca, current_date);
  end if;
  -- A system OneJur has no screen of yet is registered now, in the pattern of the Projudi of TJBA (2026-12-18).
  perform private.screen_system_ensure(l.court, v_system);
  if v_system is distinct from l.system then
    update lawsuits.lawsuits set system = v_system, system_by = case when v_system is not null then 'platform' end,
      system_approved_at = null, system_approved_by = null, system_refused_reason = null
    where id = l.id;
    if v_system is not null then
      perform private.record_work('lawsuits.system_named', l.org_id, l.case_id, 'lawsuit', l.id::text);
      if (select m.mode from private.autonomy_mode(l.org_id, 'court_system') m) = 'auto' then
        update lawsuits.lawsuits set system_approved_at = now() where id = l.id;
        perform private.record_work('lawsuits.system_approved', l.org_id, l.case_id, 'lawsuit', l.id::text);
      end if;
    end if;
  end if;
  if l.unit is null and l.comarca is not null then
    select min(u.name) into v_unit from ref.court_units u
    where u.court = l.court and u.comarca = l.comarca and u.kind = coalesce(l.kind, 'juizado')
    having count(*) = 1;
    if v_unit is not null then
      update lawsuits.lawsuits set unit = v_unit, unit_by = 'platform' where id = l.id;
    end if;
  end if;
  if c.area_id is not null and l.class_confirmed_at is null then
    select * into t from filing.case_type_filings x
    where x.org_id = l.org_id and x.area_id = c.area_id and x.case_type = coalesce(c.case_type, '')
      and x.kind = coalesce(l.kind, 'juizado');
    if t.org_id is not null then
      update lawsuits.lawsuits set class_name = left(t.class_name, 80), subject = left(t.subject, 300),
        class_by = 'platform', class_confirmed_at = now()
      where id = l.id;
    elsif l.class_name is null then
      perform private.enqueue('lawsuits.class_propose', l.id::text, l.org_id);
    end if;
  end if;
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit;
  if l.system is not null and l.system_approved_at is null and l.system_refused_reason is null then
    perform private.attention_open('lawsuits.system_approve', l.org_id, 'lawsuit', l.id::text, l.case_id, null, null,
      null, null, jsonb_build_object('system', l.system));
  else
    perform private.attention_close('lawsuits.system_approve', l.org_id, 'lawsuit', l.id::text);
  end if;
  if c.area_id is not null and l.class_confirmed_at is null and l.class_name is not null then
    perform private.attention_open('lawsuits.class_confirm', l.org_id, 'lawsuit', l.id::text, l.case_id);
  else
    perform private.attention_close('lawsuits.class_confirm', l.org_id, 'lawsuit', l.id::text);
  end if;
  perform private.enqueue('filing.package_check', k.id::text, l.org_id)
  from filing.packages k where k.lawsuit_id = l.id and k.status = 'built';
  -- A system whose screen asks each claimant's e-mail and mobile has them asked of the client now, before the package
  -- waits for them (TB-081).
  perform private.contact_ask(l.case_id);
end
$$;
