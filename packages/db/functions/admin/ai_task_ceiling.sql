-- The operator's ceiling of a task (parity IA-017): autonomous, sampled with its share, or approval, which holds the
-- decision the task takes in every firm. The strictest of the ceiling and the firm's choice holds. With a note of 8
-- to 500 characters, at aal2. Returns changed or unchanged.
create or replace function admin.ai_task_ceiling(p_task text, p_ceiling text, p_percent int, p_note text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  t ai.tasks;
  pct int := case when p_ceiling = 'sampled' then p_percent end;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_ceiling is null or p_ceiling not in ('autonomous', 'sampled', 'approval')
     or (p_ceiling = 'sampled' and (pct is null or pct not between 1 and 100)) then
    raise exception 'ceiling_invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  select * into t from ai.tasks x where x.key = p_task for update;
  if t.key is null then
    raise exception 'task_unknown' using errcode = 'P0002';
  end if;
  if t.ceiling = p_ceiling and t.ceiling_percent is not distinct from pct then
    return 'unchanged';
  end if;
  update ai.tasks set ceiling = p_ceiling, ceiling_percent = pct where key = t.key;
  perform private.record_audit('admin.ai_task_ceiling', null, 'ai_task', t.key,
    jsonb_build_object('from', t.ceiling, 'to', p_ceiling, 'percent', pct, 'note', note));
  return 'changed';
end
$$;
