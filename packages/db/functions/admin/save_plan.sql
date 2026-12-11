-- The operator writes a plan (parity ID-047, ID-056; rule 4, plans are data): its key (never changed once made), its
-- name, its price in cents by cycle (a plan on sale has a monthly price; a yearly one is optional), whether it is on
-- sale, its limits (a whole number of at least 0 per key) and its position. The firms on the plan get its limits
-- again at once; a live subscription keeps the value it was bought at (the provider charges that), so a new price
-- reaches only new subscriptions and changes of plan. Returns created, saved or unchanged.
create or replace function admin.save_plan(
  p_key text,
  p_name text,
  p_monthly integer,
  p_yearly integer,
  p_on_sale boolean,
  p_limits jsonb,
  p_position integer
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_limits jsonb := coalesce(p_limits, '{}'::jsonb);
  old billing.plans;
  outcome text;
  firm uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_key is null or p_key !~ '^[a-z][a-z0-9_]{1,30}$' or p_on_sale is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 60 then
    raise exception 'name_invalid' using errcode = '22023';
  end if;
  if (p_monthly is not null and p_monthly <= 0) or (p_yearly is not null and p_yearly <= 0) then
    raise exception 'price_invalid' using errcode = '22023';
  end if;
  if p_on_sale and p_monthly is null then
    raise exception 'price_missing' using errcode = '22023';
  end if;
  if jsonb_typeof(v_limits) <> 'object' or exists (
    select 1 from jsonb_each(v_limits) l
    where l.key !~ '^[a-z][a-z0-9_]{1,40}$' or jsonb_typeof(l.value) <> 'number'
       or (l.value)::numeric < 0 or (l.value)::numeric <> trunc((l.value)::numeric)
  ) then
    raise exception 'limits_invalid' using errcode = '22023';
  end if;

  select * into old from billing.plans p where p.key = p_key for update;
  if old.key is null then
    insert into billing.plans (key, name, monthly_cents, yearly_cents, on_sale, limits, position)
    values (p_key, v_name, p_monthly, p_yearly, p_on_sale, v_limits, coalesce(p_position, 0));
    outcome := 'created';
  elsif (old.name, old.monthly_cents, old.yearly_cents, old.on_sale, old.limits, old.position)
        is not distinct from (v_name, p_monthly, p_yearly, p_on_sale, v_limits, coalesce(p_position, old.position)) then
    return 'unchanged';
  else
    update billing.plans p
    set name = v_name, monthly_cents = p_monthly, yearly_cents = p_yearly, on_sale = p_on_sale, limits = v_limits,
        position = coalesce(p_position, p.position)
    where p.key = p_key;
    outcome := 'saved';
    if old.limits is distinct from v_limits then
      for firm in select e.org_id from core.firm_entitlements e where e.plan_key = p_key loop
        perform private.billing_settle(firm);
      end loop;
    end if;
  end if;
  perform private.record_audit('admin.plan_saved', null, 'plan', p_key, jsonb_build_object(
    'outcome', outcome, 'name', v_name, 'monthly_cents', p_monthly, 'yearly_cents', p_yearly,
    'on_sale', p_on_sale, 'limits', v_limits));
  return outcome;
end
$$;
