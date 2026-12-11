-- Since when the AI behind a task is down, for the person who waits on it (parity IA-008): the provider of the task's
-- general text in force, while the platform's account at it is refused; null when it is up, or the task has no text in
-- force. The firm reads only this moment, never the provider's code nor the operator's notes. A platform fact, the
-- same for every firm, so it asks no firm of the caller, only a session.
create or replace function api.ai_down_since(p_task text)
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select h.down_since
  from ai.prompt_versions v
  join ai.provider_health h on h.provider = v.provider
  where (select auth.uid()) is not null
    and v.task = p_task and v.module_key is null and v.is_active
  limit 1
$$;
