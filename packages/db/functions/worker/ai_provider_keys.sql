-- What the worker of production holds of each provider's key (parity IA-A02; docs/PLANO.md 4.7): reported when it
-- starts, {"anthropic": true, "gemini": false}, never the key itself. The console says it beside the provider's health
-- and refuses a version of a provider production has no key for. Answers how many providers it marked.
create or replace function worker.ai_provider_keys(p_keys jsonb)
returns int
language sql volatile security definer set search_path = ''
as $$
  with marked as (
    update ai.provider_health h
    set has_key = (p_keys ->> h.provider)::boolean, key_seen_at = now()
    where jsonb_typeof(p_keys -> h.provider) = 'boolean'
    returning 1
  )
  select count(*)::int from marked
$$;
