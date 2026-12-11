-- A version of a task's instructions is immutable once written (parity IA-005): a correction is the next version.
-- Only whether it is in force and its note may change; a version a run used is never deleted (the run names it).
create or replace function private.prompt_version_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from ai.runs r where r.version_id = old.id) then
      raise exception 'prompt_version_used' using errcode = '23503';
    end if;
    return old;
  end if;
  if (new.task, new.module_key, new.version, new.provider, new.model, new.effort, new.max_tokens, new.system_prompt,
      new.output_schema)
     is distinct from
     (old.task, old.module_key, old.version, old.provider, old.model, old.effort, old.max_tokens, old.system_prompt,
      old.output_schema) then
    raise exception 'prompt_version_immutable' using errcode = '55000';
  end if;
  return new;
end
$$;
