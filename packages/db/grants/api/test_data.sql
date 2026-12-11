-- The test firm's data (parity ID-046; D44): every person of a firm reads whether it is a test firm and the counts at
-- aal2; who decides for a test firm erases them.
grant execute on function api.test_data_view() to authenticated;
grant execute on function api.clear_test_data(text) to authenticated;
