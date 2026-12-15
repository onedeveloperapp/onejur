-- A person of the firm writes an item of a task's checklist (parity TR-030): a new one at its end, a change of its words,
-- checked or not, or its removal. At most 30 items of 1 to 200 letters (TR-A08). OneJur's own task too: its checklist is
-- the firm's. Returns the item (null when it was removed).
create or replace function api.task_checklist_save(p_task uuid, p_item uuid, p_text text, p_done boolean, p_remove boolean)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  t work.tasks;
  i work.task_checklist_items;
  v_text text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
  v_id uuid;
begin
  select * into t from work.tasks x where x.id = p_task and x.org_id = firm for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if p_item is not null then
    select * into i from work.task_checklist_items x where x.id = p_item and x.task_id = t.id;
    if not found then
      raise exception 'item_not_found' using errcode = 'P0002';
    end if;
    if coalesce(p_remove, false) then
      delete from work.task_checklist_items where id = i.id;
      perform private.task_event(t.id, firm, 'task.checklist', jsonb_build_object('removed', i.id));
      return null;
    end if;
    if p_text is not null and (v_text is null or char_length(v_text) > 200 or v_text ~ '[[:cntrl:]]') then
      raise exception 'item' using errcode = '22023';
    end if;
    update work.task_checklist_items x
    set text = coalesce(v_text, x.text),
        done_at = case when p_done is null then x.done_at when p_done then coalesce(x.done_at, now()) end,
        done_by = case when p_done is null then x.done_by when p_done then coalesce(x.done_by, auth.uid()) end
    where x.id = i.id;
    if p_done is not null and p_done <> (i.done_at is not null) then
      perform private.task_event(t.id, firm, 'task.checklist', jsonb_build_object('item', i.id, 'done', p_done));
    end if;
    return i.id;
  end if;
  if v_text is null or char_length(v_text) > 200 or v_text ~ '[[:cntrl:]]' then
    raise exception 'item' using errcode = '22023';
  end if;
  if (select count(*) from work.task_checklist_items x where x.task_id = t.id) >= 30 then
    raise exception 'checklist_full' using errcode = '22023';
  end if;
  insert into work.task_checklist_items (org_id, task_id, position, text, done_at, done_by)
  values (firm, t.id, coalesce((select max(x.position) from work.task_checklist_items x where x.task_id = t.id), 0) + 1,
          v_text, case when p_done then now() end, case when p_done then auth.uid() end)
  returning id into v_id;
  perform private.task_event(t.id, firm, 'task.checklist', jsonb_build_object('added', v_id));
  return v_id;
end
$$;
