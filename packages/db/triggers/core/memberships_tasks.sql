-- Whoever leaves the firm leaves their open tasks to nobody (private.tasks_member_left).
drop trigger if exists memberships_tasks on core.memberships;
create trigger memberships_tasks
  after delete on core.memberships
  for each row execute function private.tasks_member_left();
