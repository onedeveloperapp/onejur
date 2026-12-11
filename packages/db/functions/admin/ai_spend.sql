-- What the AI cost, for the operator (parity IA-071; D43: counts and cost, never an answer): over the last p_days days
-- (Brasília), the platform's total by day, each firm's by day, and the totals by task and by model, each with the calls
-- and those with no price apart (their cost is unknown, never zero); with the operator's exchange rate, when written.
create or replace function admin.ai_spend(p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_from date := private.brasilia_today() - (least(greatest(coalesce(p_days, 30), 1), 366) - 1);
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'from', v_from,
    'to', private.brasilia_today(),
    'usd_brl', (select s.value from ref.settings s where s.key = 'ai_usd_brl'),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'cost', d.cost, 'calls', d.calls, 'unpriced', d.unpriced)
                       order by d.day)
      from (select s.day, sum(s.cost_usd_micros) as cost, sum(s.calls) as calls, sum(s.unpriced_calls) as unpriced
            from ai.spend_days s where s.day >= v_from group by s.day) d
    ), '[]'::jsonb),
    'firms', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'cost', x.cost, 'calls', x.calls,
                                          'unpriced', x.unpriced, 'days', x.days)
                       order by x.cost desc, f.name)
      from (
        select d.org_id, sum(d.cost) as cost, sum(d.calls) as calls, sum(d.unpriced) as unpriced,
               jsonb_agg(jsonb_build_object('day', d.day, 'cost', d.cost, 'calls', d.calls) order by d.day) as days
        from (select s.org_id, s.day, sum(s.cost_usd_micros) as cost, sum(s.calls) as calls,
                     sum(s.unpriced_calls) as unpriced
              from ai.spend_days s where s.day >= v_from group by s.org_id, s.day) d
        group by d.org_id
      ) x
      join core.firms f on f.id = x.org_id
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object('task', x.task, 'name', t.name, 'cost', x.cost, 'calls', x.calls,
                                          'unpriced', x.unpriced) order by x.cost desc, x.task)
      from (select s.task, sum(s.cost_usd_micros) as cost, sum(s.calls) as calls, sum(s.unpriced_calls) as unpriced
            from ai.spend_days s where s.day >= v_from group by s.task) x
      join ai.tasks t on t.key = x.task
    ), '[]'::jsonb),
    'models', coalesce((
      select jsonb_agg(jsonb_build_object('model', x.model, 'cost', x.cost, 'calls', x.calls, 'unpriced', x.unpriced,
                                          'tokens_in', x.tokens_in, 'tokens_out', x.tokens_out,
                                          'cache_read', x.cache_read, 'cache_write', x.cache_write)
                       order by x.cost desc, x.model)
      from (select s.model, sum(s.cost_usd_micros) as cost, sum(s.calls) as calls, sum(s.unpriced_calls) as unpriced,
                   sum(s.tokens_in) as tokens_in, sum(s.tokens_out) as tokens_out,
                   sum(s.cache_read_tokens) as cache_read, sum(s.cache_write_tokens) as cache_write
            from ai.spend_days s where s.day >= v_from group by s.model) x
    ), '[]'::jsonb)
  );
end
$$;
