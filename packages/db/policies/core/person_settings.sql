-- A person's own settings are read by that person only, through api.my_profile; written by their own commands. The
-- second factor applies as on every firm table. A colleague's WhatsApp reaches a hearing through the definer that
-- links it (F6), never through this table.
alter table core.person_settings enable row level security;
drop policy if exists own_settings on core.person_settings;
create policy own_settings on core.person_settings for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists second_factor on core.person_settings;
create policy second_factor on core.person_settings as restrictive for select to authenticated
  using ((select private.aal_ok()));
