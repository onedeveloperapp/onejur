-- The setups of F1 (parity ID-027 to ID-029): every person of a firm reads them and answers their own; who manages the
-- firm account says how it works and its team and answers the firm's; who decides for the firm chooses who signs.
grant execute on function api.setup_view() to authenticated;
grant execute on function api.save_operation(jsonb, jsonb) to authenticated;
grant execute on function api.save_team(boolean, boolean) to authenticated;
grant execute on function api.set_signer(uuid, boolean) to authenticated;
grant execute on function api.answer_setup() to authenticated;
grant execute on function api.answer_my_setup() to authenticated;
