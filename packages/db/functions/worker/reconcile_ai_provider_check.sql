-- ai.provider_check is due for every provider marked down with no check waiting or running: the down mark is the truth.
create or replace function worker.reconcile_ai_provider_check() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('ai.provider_check', h.provider, null, '{}'::jsonb, now() + interval '5 minutes'))::int
  from ai.provider_health h
  where h.down_since is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'ai.provider_check' and j.key = h.provider)
$$;
