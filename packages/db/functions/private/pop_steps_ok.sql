-- Whether a POP's steps are of the shape the firm may keep (parity TR-032; the rule's popStepsProblem decides first, in
-- the command's TypeScript, and this repeats what the database holds): 1 to 30 steps, each with its title (2 to 160), its
-- day's code (D+N, D-N, "u"; up to 365), who does it (a function of the firm, a person still of it, OneJur's piece only
-- in a deadline's POP, telling the client only where there is a case, with its words of 2 to 700), up to 20 items of 1
-- to 200 letters and the earlier step it waits for. Answers the first problem's code, or null.
create or replace function private.pop_steps_ok(p_org uuid, p_trigger text, p_steps jsonb) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_step jsonb;
  v_index int := 0;
begin
  if p_steps is null or jsonb_typeof(p_steps) <> 'array' or jsonb_array_length(p_steps) not between 1 and 30 then
    return 'steps_count';
  end if;
  for v_step in select value from jsonb_array_elements(p_steps) loop
    v_index := v_index + 1;
    if jsonb_typeof(v_step) <> 'object'
       or coalesce(char_length(btrim(v_step ->> 'title')), 0) not between 2 and 160 or (v_step ->> 'title') ~ '[[:cntrl:]]' then
      return 'title';
    end if;
    if coalesce(v_step ->> 'offset', '') !~ '^D[+-][0-9]{1,3}u?$'
       or (regexp_match(v_step ->> 'offset', '^D[+-]([0-9]{1,3})'))[1]::int > 365 then
      return 'offset';
    end if;
    if coalesce(v_step ->> 'who', '') not in ('responsible', 'case_lawyer', 'function', 'person', 'applier', 'one') then
      return 'who';
    end if;
    if v_step ->> 'who' = 'function'
       and coalesce(v_step ->> 'function', '') not in ('socio', 'advogado', 'controladoria', 'atendimento') then
      return 'function';
    end if;
    if v_step ->> 'who' = 'person' and not exists (
      select 1 from core.memberships m where m.org_id = p_org and m.user_id::text = v_step ->> 'user') then
      return 'person';
    end if;
    if v_step ->> 'who' = 'one' and not (
         (v_step ->> 'one_work' = 'piece' and p_trigger = 'deadline')
         or (v_step ->> 'one_work' = 'notify_client' and p_trigger in ('deadline', 'case_opened', 'manual'))) then
      return 'one_work';
    end if;
    if v_step ->> 'who' = 'one' and v_step ->> 'one_work' = 'notify_client'
       and coalesce(char_length(btrim(v_step ->> 'message')), 0) not between 2 and 700 then
      return 'message';
    end if;
    if v_step ? 'checklist' and (jsonb_typeof(v_step -> 'checklist') <> 'array'
       or jsonb_array_length(v_step -> 'checklist') > 20
       or exists (select 1 from jsonb_array_elements(v_step -> 'checklist') c
                  where jsonb_typeof(c) <> 'string' or char_length(btrim(c #>> '{}')) not between 1 and 200)) then
      return 'checklist';
    end if;
    if v_step ->> 'after' is not null
       and ((v_step ->> 'after') !~ '^[0-9]{1,2}$' or (v_step ->> 'after')::int not between 1 and v_index - 1) then
      return 'after';
    end if;
  end loop;
  return null;
end
$$;
