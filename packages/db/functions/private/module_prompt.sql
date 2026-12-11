-- The version of a task's instructions a module's work reads (parity IA-028; the owner, 2026-11-11 and 2026-12-05):
-- the one the module's version pins, for a task the module names, of a firm that has the module, by the version the
-- work was opened under (private.module_version_effective). Null for everything else, which reads the general text
-- in force: a text written for a module reaches its work only through a published version of the module.
create or replace function private.module_prompt(p_org uuid, p_task text, p_module text, p_version uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select pv.id
  from ref.modules m
  join core.firm_modules fm on fm.module_key = m.key and fm.org_id = p_org
  join ref.module_versions v on v.id = private.module_version_effective(m.key, p_version)
  join ai.prompt_versions pv on pv.task = p_task
    and pv.id::text = v.manifest -> 'prompts' ->> p_task
  where m.key = p_module and p_task = any (m.version_tasks)
$$;
