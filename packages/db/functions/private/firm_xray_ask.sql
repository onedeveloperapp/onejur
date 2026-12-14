-- OneJur reads the DJEN of a registration at the bar for a firm still to say its areas (parity TB-035): the last 30
-- days, counts only, to propose the areas in the step "Como trabalha". Never for a firm that already chose its own,
-- never twice for a registration within a day. Called where a person of the firm gives their registration, and by the
-- step itself when nothing was read.
create or replace function private.firm_xray_ask(p_org uuid, p_uf text, p_number text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_org is null
     or exists (select 1 from core.firm_areas a where a.org_id = p_org and a.removed_at is null and a.source <> 'module')
     or exists (select 1 from ops.djen_xrays x where x.org_id = p_org and x.uf = p_uf and x.number = p_number
                and x.asked_at > now() - interval '1 day') then
    return null;
  end if;
  insert into ops.djen_xrays (org_id, uf, number, days, asked_by)
  values (p_org, p_uf, p_number, 30, auth.uid())
  returning id into v_id;
  perform private.enqueue('lawsuits.djen_xray', v_id::text, p_org);
  return v_id;
end
$$;
