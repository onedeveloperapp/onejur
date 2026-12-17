-- Whether OneJur sells any plan now, for the frame's indicator: "Ver os planos" shows only when a plan is on sale (the
-- review of 2026-12-17, settings-setup-17). The plans are the platform's reference and a person reads no table of billing.
create or replace function private.plans_on_sale() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from billing.plans p where p.on_sale)
$$;
