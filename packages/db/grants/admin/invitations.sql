-- Only the role operator, which the server takes at aal2 for an operator (src/infra/db.ts).
grant execute on function admin.invite_founder(text, text) to operator;
grant execute on function admin.revoke_founding(uuid) to operator;
grant execute on function admin.founding_invitations() to operator;
