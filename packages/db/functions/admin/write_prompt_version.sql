-- A new version of a task's text, written by the operator (parity IA-029; 4.7): the general text goes into force at
-- once, the one before it kept as history; a module's text (only of a task the module's version pins) becomes the
-- module's text in force, which reaches the module's work only through the module's next published version (the
-- owner, 2026-11-11). Refused: a provider production said it holds no key for (IA-A02: never a silent swap, the work
-- would fail); an output schema that lost a key a text in force of the task requires (schema_lost, with the paths in
-- the detail); the knobs out of their range; a note of fewer than 8 or more than 500 characters. At aal2, audited.
-- Returns the number of the new version.
create or replace function admin.write_prompt_version(
  p_task text,
  p_module text,
  p_provider text,
  p_model text,
  p_effort text,
  p_max_tokens int,
  p_system_prompt text,
  p_output_schema jsonb,
  p_note text
) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  note text := btrim(coalesce(p_note, ''));
  prompt text := btrim(coalesce(p_system_prompt, ''));
  module text := nullif(btrim(coalesce(p_module, '')), '');
  v_lost text[];
  v_version int;
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from ai.tasks t where t.key = p_task) then
    raise exception 'task_unknown' using errcode = 'P0002';
  end if;
  if module is not null and not exists (
    select 1 from ref.modules m where m.key = module and p_task = any (m.version_tasks)
  ) then
    raise exception 'module_task' using errcode = '22023';
  end if;
  if p_provider is null or p_provider not in ('anthropic', 'gemini') then
    raise exception 'provider_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from ai.provider_health h where h.provider = p_provider and h.has_key = false) then
    raise exception 'provider_without_key' using errcode = '22023';
  end if;
  if p_model is null or p_model !~ '^[a-z0-9][a-z0-9.-]{1,60}$' then
    raise exception 'model_invalid' using errcode = '22023';
  end if;
  if (p_effort is not null and p_effort not in ('low', 'medium', 'high', 'xhigh', 'max'))
     or (p_provider = 'anthropic' and p_effort is null) then
    raise exception 'effort_invalid' using errcode = '22023';
  end if;
  if p_max_tokens is null or p_max_tokens not between 16 and 128000 then
    raise exception 'max_tokens_invalid' using errcode = '22023';
  end if;
  if char_length(prompt) not between 1 and 100000 then
    raise exception 'prompt_invalid' using errcode = '22023';
  end if;
  if p_output_schema is null or jsonb_typeof(p_output_schema) <> 'object' or p_output_schema ->> 'type' <> 'object' then
    raise exception 'schema_invalid' using errcode = '22023';
  end if;
  if char_length(note) not between 8 and 500 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  -- One writer of a task at a time: the number and the text in force move together.
  perform pg_advisory_xact_lock(hashtext('ai.prompt_versions:' || p_task));
  select array_agg(distinct lost order by lost) into v_lost
  from ai.prompt_versions v
  cross join lateral unnest(private.schema_lost(v.output_schema, p_output_schema)) lost
  where v.task = p_task and v.is_active;
  if cardinality(v_lost) > 0 then
    raise exception 'schema_lost' using errcode = '22023', detail = array_to_string(v_lost, ', ');
  end if;
  select coalesce(max(v.version), 0) + 1 into v_version
  from ai.prompt_versions v
  where v.task = p_task and v.module_key is not distinct from module;
  update ai.prompt_versions v set is_active = false
  where v.task = p_task and v.module_key is not distinct from module and v.is_active;
  insert into ai.prompt_versions (task, module_key, version, provider, model, effort, max_tokens, system_prompt,
                                  output_schema, note, is_active)
  values (p_task, module, v_version, p_provider, p_model, p_effort, p_max_tokens, prompt, p_output_schema, note, true)
  returning id into v_id;
  perform private.record_audit('admin.prompt_version_written', null, 'prompt_version', v_id::text,
    jsonb_build_object('task', p_task, 'module', module, 'version', v_version, 'provider', p_provider,
                       'model', p_model, 'note', note));
  return v_version;
end
$$;
