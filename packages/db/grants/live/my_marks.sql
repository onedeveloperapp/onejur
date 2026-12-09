-- The screens ask for their marks through it, from the server or from the browser through the Data API.
grant execute on function live.my_marks(uuid) to authenticated;
