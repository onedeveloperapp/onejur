-- A person of the firm names the court's system a planned lawsuit goes to, where OneJur's is not it (parity TB-017,
-- TB-A04; the user, 2026-12-16): one of the systems the court has, with why. It is approved by them at once, and OneJur
-- never names another over it while the lawsuit stays at the same court; a package already built is built again for it.
-- Never OneJur, never a support visit.
create or replace function api.lawsuit_system_name(p_lawsuit uuid, p_system text, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm for update;
  if not found or l.status <> 'planned' then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from ref.court_systems s where s.court = l.court and s.system = p_system)
     and not exists (select 1 from ref.court_system_comarcas c where c.court = l.court and c.system = p_system) then
    raise exception 'system_invalid' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) not between 4 and 500 then
    raise exception 'refuse_reason' using errcode = '22023';
  end if;
  update lawsuits.lawsuits
  set system = p_system, system_by = 'person', system_approved_at = now(), system_approved_by = auth.uid(),
      system_refused_reason = null
  where id = l.id;
  perform private.attention_close('lawsuits.system_approve', firm, 'lawsuit', l.id::text);
  perform private.record_audit('lawsuits.system_decided', firm, 'lawsuit', l.id::text,
    jsonb_build_object('system', p_system, 'approved', true, 'named', true, 'was', l.system, 'reason', v_reason));
  perform private.enqueue('filing.package_check', k.id::text, firm)
  from filing.packages k where k.lawsuit_id = l.id and k.status = 'built';
end
$$;
