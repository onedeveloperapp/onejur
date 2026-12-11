-- What ai.provider_check asks the provider with: whether the provider is down, and the model of a version in force
-- that names it (the check is the smallest call that model answers, with nothing of a firm). Null model: no version
-- in force names the provider, and there is nothing to check.
create or replace function worker.ai_provider_target(p_provider text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'down', coalesce((select h.down_since is not null from ai.provider_health h where h.provider = p_provider), false),
    'model', (select v.model from ai.prompt_versions v where v.provider = p_provider and v.is_active
              order by v.max_tokens, v.model limit 1)
  )
$$;
