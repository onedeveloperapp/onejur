-- The door of F1: a person founds, joins and lists what is addressed to them; who manages the firm invites and
-- revokes. The page by token reads its invitation through the server's own role, never anon.
grant execute on function api.found_firm(uuid, text, core.firm_function) to authenticated;
grant execute on function api.accept_invitation(uuid) to authenticated;
grant execute on function api.my_invitations() to authenticated;
grant execute on function api.invite(text, core.firm_role, core.firm_function) to authenticated;
grant execute on function api.revoke_invitation(uuid) to authenticated;
grant execute on function api.invitation_preview(text) to app_server;
