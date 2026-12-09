-- Called by the policies and functions a signed-in person reaches; nobody else.
grant execute on function private.session_alive() to authenticated;
