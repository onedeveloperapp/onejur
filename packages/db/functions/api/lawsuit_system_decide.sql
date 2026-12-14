-- A person of the firm approves the court's system OneJur named for a lawsuit, or does not, saying why (parity TB-017;
-- the owner of ONE, 2026-10-27: the system is OneJur's, the firm only approves). Never OneJur, never a support visit.
create or replace function api.lawsuit_system_decide(p_lawsuit uuid, p_approve boolean, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm for update;
  if not found or l.system is null or l.status <> 'planned' then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if p_approve then
    update lawsuits.lawsuits set system_approved_at = now(), system_approved_by = auth.uid(),
      system_refused_reason = null where id = l.id;
  else
    if v_reason is null or char_length(v_reason) not between 4 and 500 then
      raise exception 'refuse_reason' using errcode = '22023';
    end if;
    update lawsuits.lawsuits set system_approved_at = null, system_approved_by = null, system_refused_reason = v_reason
    where id = l.id;
  end if;
  perform private.attention_close('lawsuits.system_approve', firm, 'lawsuit', l.id::text);
  perform private.record_audit('lawsuits.system_decided', firm, 'lawsuit', l.id::text,
    jsonb_build_object('system', l.system, 'approved', p_approve));
  perform private.enqueue('filing.package_check', k.id::text, firm)
  from filing.packages k where k.lawsuit_id = l.id and k.status = 'built';
end
$$;
