-- Whether OneJur may sign a package's files now (parity TB-113): where the firm leaves the decision sign_package to
-- OneJur; else once a lawyer of the lawsuit asked it after the package was last built (a new build asks again).
create or replace function private.package_sign_allowed(p_package uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select m.mode from private.autonomy_mode(k.org_id, 'sign_package') m) = 'auto'
      or (k.sign_asked_at is not null and k.sign_asked_at >= coalesce(k.built_at, k.sign_asked_at))
  from filing.packages k
  where k.id = p_package
$$;
