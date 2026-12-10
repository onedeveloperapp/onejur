-- my_viewer asks it first, for every signed-in person (src/infra/db.ts).
grant execute on function private.visit_enter() to authenticated;
