-- Called by the policies and functions a signed-in person reaches; nobody else.
grant execute on function private.firm_of_user() to authenticated;
