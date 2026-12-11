-- Called by the frame's read (api.my_frame), which a signed-in person reaches; nobody else.
grant execute on function private.plan_name(text) to authenticated;
