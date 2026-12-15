-- The settings of F1 (parity ID-020, ID-021, ID-022, ID-039): every person reads and changes their own account; who
-- manages the firm account changes the firm's name and where it is, and every person of the firm reads them.
grant execute on function api.my_profile() to authenticated;
grant execute on function private.my_login() to authenticated;
grant execute on function api.set_my_photo(uuid) to authenticated;
grant execute on function api.remove_my_photo() to authenticated;
grant execute on function api.set_my_profile(text, text) to authenticated;
grant execute on function api.set_my_whatsapp(text) to authenticated;
grant execute on function api.set_my_news(boolean) to authenticated;
grant execute on function api.set_my_team_whatsapp(boolean) to authenticated;
grant execute on function api.my_bar_registrations() to authenticated;
grant execute on function api.add_bar_registration(text, text, text) to authenticated;
grant execute on function api.remove_bar_registration(uuid) to authenticated;
grant execute on function api.rename_firm(text) to authenticated;
grant execute on function api.set_firm_office(text, text, text, text, text, text, text, text, text, text, text, text)
  to authenticated;
grant execute on function api.confirm_firm_office() to authenticated;
grant execute on function api.firm_profile_view() to authenticated;
grant execute on function api.my_access_trail(integer) to authenticated;
