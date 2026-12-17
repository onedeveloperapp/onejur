-- The facts of the setups (private.setup_owed) follow every write of the tables they read: each refreshes its firm's
-- lines of what waits and the steps done (private.setup_changed), in the same transaction.
drop trigger if exists firm_profile_setup on core.firm_profile;
create trigger firm_profile_setup after insert or update or delete on core.firm_profile
  for each row execute function private.setup_changed();
drop trigger if exists firm_operation_setup on core.firm_operation;
create trigger firm_operation_setup after insert or update or delete on core.firm_operation
  for each row execute function private.setup_changed();
drop trigger if exists firm_areas_setup on core.firm_areas;
create trigger firm_areas_setup after insert or update or delete on core.firm_areas
  for each row execute function private.setup_changed();
drop trigger if exists firm_signers_setup on core.firm_signers;
create trigger firm_signers_setup after insert or update or delete on core.firm_signers
  for each row execute function private.setup_changed();
drop trigger if exists memberships_setup on core.memberships;
create trigger memberships_setup after insert or delete or update of firm_function, role on core.memberships
  for each row execute function private.setup_changed();
drop trigger if exists invitations_setup on core.invitations;
create trigger invitations_setup after insert or update or delete on core.invitations
  for each row execute function private.setup_changed();
drop trigger if exists bar_registrations_setup on core.bar_registrations;
create trigger bar_registrations_setup after insert or update or delete on core.bar_registrations
  for each row execute function private.setup_changed();
drop trigger if exists person_settings_setup on core.person_settings;
create trigger person_settings_setup after insert or update of whatsapp or delete on core.person_settings
  for each row execute function private.setup_changed();
drop trigger if exists firm_personalities_setup on core.firm_personalities;
create trigger firm_personalities_setup after insert or update or delete on core.firm_personalities
  for each row execute function private.setup_changed();
drop trigger if exists personality_writings_setup on core.personality_writings;
create trigger personality_writings_setup after insert or update or delete on core.personality_writings
  for each row execute function private.setup_changed();
drop trigger if exists area_scripts_setup on core.area_scripts;
create trigger area_scripts_setup after insert or update of status or delete on core.area_scripts
  for each row execute function private.setup_changed();
drop trigger if exists area_script_writings_setup on core.area_script_writings;
create trigger area_script_writings_setup after insert or update or delete on core.area_script_writings
  for each row execute function private.setup_changed();
drop trigger if exists firm_settings_setup on filing.firm_settings;
create trigger firm_settings_setup after insert or delete on filing.firm_settings
  for each row execute function private.setup_changed();
drop trigger if exists lawyer_ways_setup on filing.lawyer_ways;
create trigger lawyer_ways_setup after insert or delete on filing.lawyer_ways
  for each row execute function private.setup_changed();
-- The firm's signature account (core.setup_signature) and its WhatsApp number (core.setup_channel): only a row made,
-- gone or whose state changed, never the use of a token, which touches the row each time.
drop trigger if exists connections_setup on core.connections;
create trigger connections_setup after insert or delete on core.connections
  for each row execute function private.setup_changed();
drop trigger if exists connections_setup_status on core.connections;
create trigger connections_setup_status after update of status on core.connections
  for each row when (old.status is distinct from new.status) execute function private.setup_changed();
drop trigger if exists numbers_setup on msg.numbers;
create trigger numbers_setup after insert or delete on msg.numbers
  for each row execute function private.setup_changed();
drop trigger if exists numbers_setup_state on msg.numbers;
create trigger numbers_setup_state after update of state, provider on msg.numbers
  for each row when ((old.state, old.provider) is distinct from (new.state, new.provider))
  execute function private.setup_changed();
