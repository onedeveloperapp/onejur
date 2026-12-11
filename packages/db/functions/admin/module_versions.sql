-- The modules with their versions, for the operator (parity IA-025, IA-031): each module with the tasks its version
-- pins (with their names), what a version prepared now would hold, and each version with its state, its note, its
-- manifest, who prepared it and when, when it was published or withdrawn and why; plus the number of every version of
-- instructions a manifest names, so the console says "v6, do módulo" and never an id. The cases each version carries
-- join in F3.
create or replace function admin.module_versions()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'key', m.key,
      'name', m.name,
      'state', m.state,
      'tasks', coalesce((
        select jsonb_agg(jsonb_build_object('key', x.key, 'name', coalesce(t.name, x.key)) order by x.ord)
        from unnest(m.version_tasks) with ordinality as x (key, ord)
        left join ai.tasks t on t.key = x.key
      ), '[]'::jsonb),
      'now', private.module_snapshot(m.key),
      'versions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', v.id, 'version', v.version, 'status', v.status, 'note', v.note, 'manifest', v.manifest,
          'withdraw_reason', v.withdraw_reason, 'created_at', v.created_at, 'created_by_name', p.display_name,
          'published_at', v.published_at, 'withdrawn_at', v.withdrawn_at
        ) order by v.version desc)
        from ref.module_versions v
        left join core.profiles p on p.id = v.created_by
        where v.module_key = m.key
      ), '[]'::jsonb),
      'prompts', coalesce((
        select jsonb_object_agg(pv.id::text, jsonb_build_object(
          'task', pv.task, 'version', pv.version, 'module', pv.module_key is not null))
        from ai.prompt_versions pv
        where pv.task = any (m.version_tasks)
      ), '{}'::jsonb)
    ) order by m.position, m.key)
    from ref.modules m
  ), '[]'::jsonb);
end
$$;
