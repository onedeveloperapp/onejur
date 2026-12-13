-- What a version of a module would hold if the operator prepared it now (parity IA-025, IA-026): the version of each
-- AI task the module names (the text written for the module when one is in force, else the general text in force),
-- the platform's models of the module (F5), and the documents by problem, which F3 adds as it makes them. Read by
-- admin.draft_module_version and by the console, to say what changed since the latest published.
create or replace function private.module_snapshot(p_module text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'documents', '{}'::jsonb,
    'prompts', coalesce((
      select jsonb_object_agg(t.task, pv.id order by t.task)
      from ref.modules m
      cross join lateral unnest(m.version_tasks) as t (task)
      cross join lateral (
        select x.id from ai.prompt_versions x
        where x.task = t.task and x.is_active and (x.module_key = m.key or x.module_key is null)
        order by x.module_key is null
        limit 1
      ) pv
      where m.key = p_module
    ), '{}'::jsonb),
    -- The module's live platform models, by id: a change of one is a new model, which a new version names.
    'pieces', coalesce((
      select jsonb_object_agg(r.id::text, r.name order by r.id)
      from ref.models r where r.module_key = p_module and r.retired_at is null
    ), '{}'::jsonb)
  )
$$;
