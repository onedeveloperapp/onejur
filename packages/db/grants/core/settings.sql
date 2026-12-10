-- The settings of F1 (parity ID-020, ID-022, ID-039): read under their policies by the invoker functions of api;
-- written only by commands.
grant select on core.person_settings to authenticated;
grant select on core.bar_registrations to authenticated;
grant select on core.firm_profile to authenticated;
