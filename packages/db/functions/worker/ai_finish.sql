-- The second trip of a run (docs/PLANO.md 4.7; parity IA-006, IA-007, IA-008): records what came of it, prices what
-- the provider reported, adds it to the firm's day, and, when the provider refused the platform's account, marks the
-- provider down (the operators told once, ai.provider_check asked in five minutes). A run already closed (its job's
-- lease ended while the model answered) keeps its status and its lack of answer: only what the late call consumed is
-- still recorded. The answer stays on the run until output_until (ai_output_days, 30: D10), for a new reservation of
-- the same content to be answered without paying twice; the domain's row is where it lives. An answer that closes
-- its run is weighed against how the firm takes the task's decision (private.ai_wait): approval names the row that
-- waits for a person, and shadow says the task only watches; either way the domain does not apply it now.
create or replace function worker.ai_finish(
  p_run uuid,
  p_status text,
  p_output jsonb default null,
  p_error_code text default null,
  p_model text default null,
  p_tokens_in int default null,
  p_tokens_out int default null,
  p_cache_read int default null,
  p_cache_write int default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r ai.runs;
  v_used boolean := p_model is not null;
  v_cost bigint;
  v_provider text;
  v_days int := coalesce((private.knobs() ->> 'ai_output_days')::int, 30);
  v_was_down boolean;
  v_closed boolean := false;
  v_approval uuid;
begin
  if p_status not in ('succeeded', 'failed', 'blocked') then
    raise exception 'run_status_invalid' using errcode = '22023';
  end if;
  select * into r from ai.runs where id = p_run for update;
  if r.id is null then
    raise exception 'run_unknown' using errcode = 'P0002';
  end if;
  if v_used then
    v_cost := private.ai_cost(p_model, p_tokens_in, p_tokens_out, p_cache_read, p_cache_write, r.started_at);
  end if;

  if r.status = 'running' then
    update ai.runs
    set status = p_status,
        output = case when p_status = 'succeeded' then p_output end,
        output_until = case when p_status = 'succeeded' then now() + make_interval(days => v_days) end,
        error_code = case when p_status = 'succeeded' then null else coalesce(p_error_code, 'failed') end,
        model = p_model,
        tokens_in = coalesce(p_tokens_in, 0),
        tokens_out = coalesce(p_tokens_out, 0),
        cache_read_tokens = coalesce(p_cache_read, 0),
        cache_write_tokens = coalesce(p_cache_write, 0),
        cost_usd_micros = coalesce(v_cost, 0),
        priced = case when v_used then v_cost is not null end,
        finished_at = now()
    where id = r.id
    returning * into r;
    v_closed := true;
  elsif v_used and r.model is null then
    update ai.runs
    set model = p_model, tokens_in = coalesce(p_tokens_in, 0), tokens_out = coalesce(p_tokens_out, 0),
        cache_read_tokens = coalesce(p_cache_read, 0), cache_write_tokens = coalesce(p_cache_write, 0),
        cost_usd_micros = coalesce(v_cost, 0), priced = v_cost is not null
    where id = r.id;
  end if;

  -- What the provider billed counts on the firm's day, whatever became of the run.
  if v_used then
    insert into ai.spend_days as s (org_id, day, task, model, calls, unpriced_calls, tokens_in, tokens_out,
                                    cache_read_tokens, cache_write_tokens, cost_usd_micros)
    values (r.org_id, (r.started_at at time zone 'America/Sao_Paulo')::date, r.task, p_model, 1,
            case when v_cost is null then 1 else 0 end, coalesce(p_tokens_in, 0), coalesce(p_tokens_out, 0),
            coalesce(p_cache_read, 0), coalesce(p_cache_write, 0), coalesce(v_cost, 0))
    on conflict (org_id, day, task, model) do update
    set calls = s.calls + 1,
        unpriced_calls = s.unpriced_calls + excluded.unpriced_calls,
        tokens_in = s.tokens_in + excluded.tokens_in,
        tokens_out = s.tokens_out + excluded.tokens_out,
        cache_read_tokens = s.cache_read_tokens + excluded.cache_read_tokens,
        cache_write_tokens = s.cache_write_tokens + excluded.cache_write_tokens,
        cost_usd_micros = s.cost_usd_micros + excluded.cost_usd_micros;
    -- The month's share of the AI the firm's plan includes: the line at 80%, in this same step.
    perform private.ai_quota_check(r.org_id);
  end if;

  if p_error_code = 'provider_account' and r.status <> 'succeeded' then
    select v.provider into v_provider from ai.prompt_versions v where v.id = r.version_id;
    select h.down_since is not null into v_was_down from ai.provider_health h where h.provider = v_provider for update;
    update ai.provider_health
    set down_since = coalesce(down_since, now()), last_code = p_error_code, checked_at = now()
    where provider = v_provider;
    if not coalesce(v_was_down, false) then
      perform private.alert_count('ai_provider_down', v_provider, p_error_code);
      perform private.enqueue('ai.provider_check', v_provider, null, '{}'::jsonb, now() + interval '5 minutes');
    end if;
  end if;

  if v_closed and r.status = 'succeeded' then
    v_approval := private.ai_wait(r.id);
  end if;

  return jsonb_build_object('status', r.status, 'cost_usd_micros', coalesce(v_cost, 0), 'priced', v_cost is not null,
    'approval', v_approval, 'shadow', (select t.shadow from ai.tasks t where t.key = r.task));
end
$$;
