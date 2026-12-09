-- The first statement of every request the server makes for a signed-in person.
grant execute on function api.my_viewer() to authenticated;
