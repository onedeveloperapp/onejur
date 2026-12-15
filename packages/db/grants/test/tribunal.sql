-- The test court (TB-105): its page by link reaches it through the server alone; the operator makes the link.
grant usage on schema test to app_server;
grant execute on function test.court_view(text), test.court_receive(text, uuid), test.court_step(text, uuid, text)
  to app_server;
-- Its statement of the test firm's money (FI-087), for the books to import.
grant execute on function test.court_statement(text) to app_server;
grant execute on function admin.test_court_link(uuid) to operator;
