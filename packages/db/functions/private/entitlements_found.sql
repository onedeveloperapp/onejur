-- What a firm founded by the operator's invitation may (D5, D6): the plan the knob founding_plan names, its limits
-- copied, with no end until a subscription or the operator writes it again.
create or replace function private.entitlements_found(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  plan billing.plans;
begin
  select * into plan from billing.plans p where p.key = coalesce(private.knobs() ->> 'founding_plan', 'cortesia');
  if not found then
    raise exception 'founding_plan_missing' using errcode = '22023';
  end if;
  insert into core.firm_entitlements (org_id, plan_key, source, limits)
  values (p_org, plan.key, 'founding', plan.limits)
  on conflict (org_id) do nothing;
end
$$;
