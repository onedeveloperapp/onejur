-- The generated statement triggers of reference data call this: the platform's revision moves, and every instance's
-- cache of the reference data sees it on its next request (docs/PLANO.md 4.3).
create or replace function private.mark_platform() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update ops.platform_rev set rev = rev + 1;
  return null;
end
$$;
