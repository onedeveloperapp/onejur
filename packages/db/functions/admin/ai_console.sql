-- The operator's console of AI, besides the cost (parity IA-008, IA-016, IA-017, IA-020, IA-073; D43): each provider's
-- health and whether production holds its key; each task with its ceiling, whether it only watches, whether it is
-- revisable, the general version in force and each module's text in force; the decisions with their hold; the measure
-- of each task over 90 days (the answers a person decided: approved as they came, corrected, rejected, returned;
-- what OneJur decided alone left out), counts only; the prices and the exchange rate.
create or replace function admin.ai_console()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'providers', coalesce((
      select jsonb_agg(jsonb_build_object('provider', h.provider, 'down_since', h.down_since, 'last_code', h.last_code,
                                          'checked_at', h.checked_at, 'has_key', h.has_key,
                                          'key_seen_at', h.key_seen_at,
                                          'in_force', (select count(*) from ai.prompt_versions v
                                                       where v.provider = h.provider and v.is_active))
                       order by h.provider)
      from ai.provider_health h
    ), '[]'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', t.key, 'name', t.name, 'shadow', t.shadow, 'active', t.active, 'revisable', t.revisable,
        'ceiling', t.ceiling, 'ceiling_percent', t.ceiling_percent,
        'general', (select jsonb_build_object('version', v.version, 'model', v.model, 'effort', v.effort,
                                              'max_tokens', v.max_tokens)
                    from ai.prompt_versions v where v.task = t.key and v.is_active and v.module_key is null),
        'modules', coalesce((select jsonb_agg(jsonb_build_object('module', v.module_key, 'version', v.version,
                                                                 'model', v.model) order by v.module_key)
                             from ai.prompt_versions v
                             where v.task = t.key and v.is_active and v.module_key is not null), '[]'::jsonb),
        'versions', (select count(*) from ai.prompt_versions v where v.task = t.key)
      ) order by t.key)
      from ai.tasks t
    ), '[]'::jsonb),
    'decisions', coalesce((
      select jsonb_agg(jsonb_build_object('key', d.key, 'stage', d.stage, 'task', d.task, 'module_key', d.module_key,
                                          'held', d.held, 'held_note', d.held_note, 'held_at', d.held_at)
                       order by d.position)
      from ai.autonomy_decisions d
    ), '[]'::jsonb),
    'accuracy', coalesce((
      select jsonb_agg(jsonb_build_object('task', x.task, 'approved', x.approved, 'edited', x.edited,
                                          'rejected', x.rejected, 'returned', x.returned) order by x.task)
      from (
        select a.task,
               count(*) filter (where a.status = 'approved' and not a.edited) as approved,
               count(*) filter (where a.status = 'approved' and a.edited) as edited,
               count(*) filter (where a.status = 'rejected') as rejected,
               count(*) filter (where a.status = 'returned') as returned
        from ai.approvals a
        where a.decided_at >= now() - interval '90 days' and not a.decided_auto
          and a.status in ('approved', 'rejected', 'returned')
        group by a.task
      ) x
    ), '[]'::jsonb),
    'prices', (select s.value -> 'models' from ref.settings s where s.key = 'ai_prices'),
    'usd_brl', (select s.value from ref.settings s where s.key = 'ai_usd_brl')
  );
end
$$;
