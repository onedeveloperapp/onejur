-- The team of F1 (parity ID-016, ID-017, ID-019): every person of a firm reads its people and seats; who manages it
-- reads its open invitations and changes the team; anybody but the titular leaves.
grant execute on function api.my_team() to authenticated;
grant execute on function api.team_invitations() to authenticated;
grant execute on function api.my_seats() to authenticated;
grant execute on function api.set_member_function(uuid, core.firm_function) to authenticated;
grant execute on function api.set_member_role(uuid, core.firm_role) to authenticated;
grant execute on function api.remove_member(uuid) to authenticated;
grant execute on function api.leave_firm() to authenticated;
grant execute on function api.transfer_ownership(uuid) to authenticated;
