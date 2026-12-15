-- OneJur's own task follows its work (parity TR-031, TR-A04; the canvas of 2026-12-03: OneJur's work shows on the board
-- as OneJur's and moves by itself, never dragged). The piece of a deadline: none yet, it waits in the first column;
-- being written, it is doing; written (to review, approved, issued), it is done. Telling the client: being sent, it is
-- doing; sent, it is done. A piece that failed or was given up, and a notice that could not go, pass the task to who
-- cares for the case, the client's words kept in its notes, so a person does by hand what OneJur could not.
create or replace function private.task_follow(p_task uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t work.tasks;
  v_state text;
  v_stage text := 'todo';
  v_handoff boolean := false;
  v_column uuid;
  v_responsible uuid;
begin
  select * into t from work.tasks x where x.id = p_task and x.by_one for update;
  if not found then
    return;
  end if;
  if t.own_work = 'piece' then
    select p.status into v_state
    from lawsuits.deadlines d
    join ref.piece_kinds k on k.act_juizado = d.act or k.act_comum = d.act
    join lawsuits.pieces p on p.lawsuit_id = d.lawsuit_id and p.kind = k.key
    where d.id = t.deadline_id
    order by p.created_at desc limit 1;
    v_stage := case when v_state = 'writing' then 'doing'
                    when v_state in ('review', 'approved', 'issued') then 'done' else 'todo' end;
    v_handoff := v_state in ('failed', 'discarded') or t.deadline_id is null;
  elsif t.own_work = 'notify_client' then
    select n.state into v_state from ops.outbound_notices n
    where n.kind = 'notice.pop_step' and n.subject_type = 'case' and n.subject_id = t.case_id::text
      and n.occurrence = t.id::text
    order by (n.state = 'sent') desc, n.reserved_at desc limit 1;
    v_stage := case when v_state = 'sending' then 'doing' when v_state = 'sent' then 'done' else 'todo' end;
    v_handoff := v_state in ('failed', 'skipped', 'unconfirmed');
  end if;
  if v_handoff then
    select c.responsible_id into v_responsible from cases.cases c
    where c.id = t.case_id
      and exists (select 1 from core.memberships m where m.org_id = t.org_id and m.user_id = c.responsible_id);
    update work.tasks set by_one = false, own_work = null, own_message = null, owner_id = v_responsible,
      notes = case when t.own_message is null then notes
                   else left(concat_ws(E'\n\n', notes, t.own_message), 4000) end,
      column_id = private.task_column_of(t.org_id, 'todo'), done_at = null, done_by = null, updated_at = now()
    where id = t.id;
    perform private.task_event(t.id, t.org_id, 'task.one_handoff', jsonb_build_object('work', t.own_work, 'state', v_state));
    perform private.task_attention(t.id);
    return;
  end if;
  v_column := private.task_column_of(t.org_id, v_stage);
  if v_column is distinct from t.column_id or (v_stage = 'done') <> (t.done_at is not null) then
    update work.tasks
    set column_id = v_column, done_at = case when v_stage = 'done' then coalesce(done_at, now()) end, done_by = null,
        updated_at = now()
    where id = t.id;
    perform private.task_event(t.id, t.org_id, 'task.one_moved', jsonb_build_object('stage', v_stage, 'state', v_state));
  end if;
  perform private.task_attention(t.id);
end
$$;
