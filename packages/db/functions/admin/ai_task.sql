-- One task for the operator's page of it (parity IA-013, IA-029, IA-073): what it is (its lanes, whether it only
-- watches, whether a person may revise its answer, its ceiling), the modules whose version pins it, and every version
-- of its text, general and of each module, newest first, with the text itself and its output schema (the platform's,
-- never a firm's) and which are in force; with whether production holds each provider's key and the models that have
-- a price.
create or replace function admin.ai_task(p_task text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  t ai.tasks;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into t from ai.tasks x where x.key = p_task;
  if t.key is null then
    raise exception 'task_unknown' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'key', t.key, 'name', t.name, 'lanes', to_jsonb(t.lanes), 'shadow', t.shadow, 'revisable', t.revisable,
    'active', t.active, 'ceiling', t.ceiling, 'ceiling_percent', t.ceiling_percent,
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object('key', m.key, 'name', m.name) order by m.position, m.key)
      from ref.modules m where t.key = any (m.version_tasks)
    ), '[]'::jsonb),
    'models', coalesce((
      select jsonb_agg(m order by m) from ref.settings s, jsonb_object_keys(s.value -> 'models') m
      where s.key = 'ai_prices'
    ), '[]'::jsonb),
    'keys', coalesce((
      select jsonb_object_agg(h.provider, h.has_key) from ai.provider_health h
    ), '{}'::jsonb),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'module', v.module_key, 'version', v.version, 'provider', v.provider, 'model', v.model,
        'effort', v.effort, 'max_tokens', v.max_tokens, 'system_prompt', v.system_prompt,
        'output_schema', v.output_schema, 'note', v.note, 'active', v.is_active, 'created_at', v.created_at,
        'runs', (select count(*) from ai.runs r where r.version_id = v.id),
        -- The answers the version's ceiling cut (IA-A20): charged as any other, and the reason to raise the ceiling.
        'cut', (select count(*) from ai.runs r where r.version_id = v.id and r.error_code = 'output_truncated')
      ) order by v.module_key nulls first, v.version desc)
      from ai.prompt_versions v where v.task = t.key
    ), '[]'::jsonb)
  );
end
$$;
