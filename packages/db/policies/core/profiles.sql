-- A profile is read by its person and by the people of the same firm (a team page names its colleagues). Written by
-- the person's own commands only. The second factor applies as on every firm table.
alter table core.profiles enable row level security;
drop policy if exists self_or_firm on core.profiles;
create policy self_or_firm on core.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (select 1 from core.memberships m where m.user_id = profiles.id and m.org_id = (select private.firm()))
  );
drop policy if exists second_factor on core.profiles;
create policy second_factor on core.profiles as restrictive for select to authenticated
  using ((select private.aal_ok()));
