-- OneJur's step "avisar o cliente" follows its notice's state (private.tasks_follow_notices).
drop trigger if exists outbound_notices_tasks on ops.outbound_notices;
create trigger outbound_notices_tasks
  after insert or update of state on ops.outbound_notices
  for each row when (new.kind = 'notice.pop_step')
  execute function private.tasks_follow_notices();
