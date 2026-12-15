-- Who decides for the firm names and orders the board's columns (parity TR-028): the list in its new order, each with
-- its id (one kept) or none (a new one), its name (2 to 40 letters) and its stage; at most 8, with a column of the stage
-- todo and one of done. A column left out leaves only when no task is in it. Returns how many columns the board has.
create or replace function api.task_columns_save(p_columns jsonb) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.pop_writer(true);
  v_item jsonb;
  v_position int := 0;
  v_name text;
  v_kept uuid[] := '{}';
  v_id uuid;
begin
  if p_columns is null or jsonb_typeof(p_columns) <> 'array' or jsonb_array_length(p_columns) not between 1 and 8 then
    raise exception 'columns' using errcode = '22023';
  end if;
  if not exists (select 1 from jsonb_array_elements(p_columns) x where x ->> 'stage' = 'todo')
     or not exists (select 1 from jsonb_array_elements(p_columns) x where x ->> 'stage' = 'done') then
    raise exception 'columns_stages' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_columns) loop
    v_name := nullif(btrim(regexp_replace(coalesce(v_item ->> 'name', ''), '\s+', ' ', 'g')), '');
    if v_name is null or char_length(v_name) not between 2 and 40 or v_name ~ '[[:cntrl:]]'
       or coalesce(v_item ->> 'stage', '') not in ('todo', 'doing', 'review', 'done') then
      raise exception 'columns' using errcode = '22023';
    end if;
    if nullif(v_item ->> 'id', '') is not null
       and exists (select 1 from work.task_columns c where c.id::text = v_item ->> 'id' and c.org_id = firm) then
      v_kept := v_kept || (v_item ->> 'id')::uuid;
    end if;
  end loop;
  if exists (select 1 from work.tasks t where t.org_id = firm and not (t.column_id = any (v_kept))) then
    raise exception 'column_has_tasks' using errcode = '22023';
  end if;
  delete from work.task_columns c where c.org_id = firm and not (c.id = any (v_kept));
  for v_item in select value from jsonb_array_elements(p_columns) loop
    v_position := v_position + 1;
    v_name := btrim(regexp_replace(v_item ->> 'name', '\s+', ' ', 'g'));
    if nullif(v_item ->> 'id', '') is not null and (v_item ->> 'id')::uuid = any (v_kept) then
      update work.task_columns set name = v_name, position = v_position, stage = v_item ->> 'stage', updated_at = now()
      where id = (v_item ->> 'id')::uuid;
    else
      insert into work.task_columns (org_id, name, position, stage)
      values (firm, v_name, v_position, v_item ->> 'stage')
      returning id into v_id;
    end if;
  end loop;
  -- A task in a column that changed its stage follows it, and what it asks of a person with it.
  for v_id in
    update work.tasks t set done_at = case when c.stage = 'done' then coalesce(t.done_at, now()) end,
      done_by = case when c.stage = 'done' then t.done_by end, updated_at = now()
    from work.task_columns c
    where c.id = t.column_id and t.org_id = firm and not t.by_one and (c.stage = 'done') <> (t.done_at is not null)
    returning t.id
  loop
    perform private.task_attention(v_id);
  end loop;
  perform private.record_audit('work.task_columns_saved', firm, 'firm', firm::text,
    jsonb_build_object('columns', v_position));
  return v_position;
end
$$;
