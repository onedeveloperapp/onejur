-- A person's devices for the browser's notices are read by that person only; written through their own commands and
-- the worker. The second factor applies as on every table of the logged area.
alter table core.push_devices enable row level security;
drop policy if exists own_devices on core.push_devices;
create policy own_devices on core.push_devices for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists second_factor on core.push_devices;
create policy second_factor on core.push_devices as restrictive for select to authenticated
  using ((select private.aal_ok()));
