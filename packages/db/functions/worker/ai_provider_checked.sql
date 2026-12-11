-- The answer of ai.provider_check (parity IA-008): the account answered, and the provider is up again (the operators
-- told once, and the runs that waited on it brought forward); or it is still refused, and the check is asked again in
-- five minutes while it stays down. Answers up or down.
create or replace function worker.ai_provider_checked(p_provider text, p_ok boolean, p_code text default null)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_was_down boolean;
begin
  select h.down_since is not null into v_was_down from ai.provider_health h where h.provider = p_provider for update;
  if v_was_down is null then
    raise exception 'provider_unknown' using errcode = '22023';
  end if;
  if p_ok then
    update ai.provider_health set down_since = null, last_code = null, checked_at = now() where provider = p_provider;
    if v_was_down then
      perform private.alert_count('ai_provider_up', p_provider, null);
      update ops.jobs set run_at = now(), updated_at = now()
      where state = 'queued' and last_error_code = 'provider_down' and run_at > now();
      perform pg_notify('jobs', l.lane) from (values ('ai-interactive'), ('ai-background'), ('ai-batch')) as l(lane);
    end if;
    return 'up';
  end if;
  update ai.provider_health set last_code = left(p_code, 64), checked_at = now() where provider = p_provider;
  if v_was_down then
    perform private.enqueue('ai.provider_check', p_provider, null, '{}'::jsonb, now() + interval '5 minutes');
  end if;
  return 'down';
end
$$;
