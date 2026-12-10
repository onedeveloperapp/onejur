-- The support's access, read by everyone of the firm and changed by who manages it or decides for it (parity OP-018).
grant execute on function api.grant_support_access(integer, text) to authenticated;
grant execute on function api.end_support_access() to authenticated;
grant execute on function api.support_access() to authenticated;
