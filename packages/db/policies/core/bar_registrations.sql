-- A registration at the bar is read by its person and by the people of the same firm (who signs a lawsuit, the lawyers
-- of a piece). Written by the person's own commands only. The second factor applies as on every firm table.
alter table core.bar_registrations enable row level security;
drop policy if exists self_or_firm on core.bar_registrations;
create policy self_or_firm on core.bar_registrations for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from core.memberships m
      where m.user_id = bar_registrations.user_id and m.org_id = (select private.firm())
    )
  );
drop policy if exists second_factor on core.bar_registrations;
create policy second_factor on core.bar_registrations as restrictive for select to authenticated
  using ((select private.aal_ok()));
