-- One version of a task's instructions, by its id: immutable, so the worker reads it once and keeps it in memory.
create or replace function worker.ai_version(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', v.id, 'task', v.task, 'provider', v.provider, 'model', v.model, 'effort', v.effort,
    'max_tokens', v.max_tokens, 'system_prompt', v.system_prompt, 'output_schema', v.output_schema
  )
  from ai.prompt_versions v
  where v.id = p_id
$$;
