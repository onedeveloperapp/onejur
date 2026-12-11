-- The notices of OneJur (parity OP-027): read with the frame and set aside by the person; written by the operator.
grant execute on function private.my_announcements() to authenticated;
grant execute on function api.dismiss_announcement(uuid) to authenticated;
grant execute on function admin.announcements() to operator;
grant execute on function admin.save_announcement(uuid, text, text, text, text, timestamptz, timestamptz) to operator;
grant execute on function admin.withdraw_announcement(uuid) to operator;
