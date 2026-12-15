-- work.pop_on_case_open is due for every case opened in the last seven days, not brought from another system, closed nor
-- refused, with no job: one whose firm has a POP of a case opened written before it and no run of it yet, or one whose
-- area's script names the firm's work and has none of it on the board (E: the hourly net). Returns how many it asked.
create or replace function worker.reconcile_pop_on_case_open() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('work.pop_on_case_open', c.id::text, c.org_id, '{}'::jsonb))::int
  from cases.cases c
  where c.opened_at > now() - interval '7 days' and c.origin <> 'import' and c.stage not in ('closed', 'refused')
    and not exists (select 1 from ops.jobs j where j.kind = 'work.pop_on_case_open' and j.key = c.id::text)
    and (
      (exists (select 1 from work.pops p where p.org_id = c.org_id and p.trigger = 'case_opened'
               and p.archived_at is null and p.created_at <= c.opened_at)
       and not exists (select 1 from work.pop_runs r where r.case_id = c.id and r.trigger = 'case_opened'))
      or (c.area_script_id is not null
          and exists (select 1 from core.area_scripts a where a.id = c.area_script_id
                      and jsonb_path_exists(a.script, '$.tarefas[*] ? (@.quem == "escritorio")'))
          and not exists (select 1 from work.tasks t where t.case_id = c.id and t.script_key is not null)))
$$;
