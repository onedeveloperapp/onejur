-- OneJur's task of a deadline's piece follows the piece (parity TR-031; docs/PLANO.md 4.2: the piece ready closes the
-- task by an invariant's trigger): when a piece of a lawsuit is written or changes its state, the OneJur's tasks of that
-- lawsuit's deadlines whose act the piece's kind answers move with it.
create or replace function private.tasks_follow_pieces() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_task uuid;
begin
  for v_task in
    select t.id from work.tasks t
    join lawsuits.deadlines d on d.id = t.deadline_id
    join ref.piece_kinds k on k.key = new.kind and (k.act_juizado = d.act or k.act_comum = d.act)
    where t.by_one and t.own_work = 'piece' and d.lawsuit_id = new.lawsuit_id
  loop
    perform private.task_follow(v_task);
  end loop;
  return new;
end
$$;
