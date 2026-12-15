-- OneJur's step "avisar o cliente" follows its notice (parity TR-A04: the task closes when the message is sent): when the
-- notice of a POP's step to the case's client is being sent, sent, or could not go, its task moves with it.
create or replace function private.tasks_follow_notices() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if new.kind = 'notice.pop_step' and new.occurrence ~ '^[0-9a-f-]{36}$'
     and (tg_op = 'INSERT' or new.state is distinct from old.state) then
    perform private.task_follow(new.occurrence::uuid);
  end if;
  return new;
end
$$;
