-- The case's Tasks card (parity TR-037): what asks somebody today or is past its day first, OneJur's own work on its own
-- line, then what comes and the latest done; who cares for the case and the people who may; the POPs the case may get by
-- hand (manual and the case's opening, never the team's nor a deadline's, which come by their own event); and whether
-- the person chooses who cares for it. Null when the case is not of the person's firm.
create or replace function api.case_tasks(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.task_reader() as id),
  c as (select x.* from cases.cases x, firm where x.id = p_case and x.org_id = firm.id),
  today as (select private.brasilia_today() as d)
  select case when not exists (select 1 from c) then null else jsonb_build_object(
    'today', (select d::text from today),
    'responsible_id', (select c.responsible_id from c),
    'responsible', (select nullif(btrim(p.display_name), '') from core.profiles p, c where p.id = c.responsible_id),
    'can_choose', private.aal_ok() and (private.decides() or private.firm_function() in ('socio', 'advogado', 'controladoria')),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', nullif(btrim(p.display_name), ''))
                                         order by lower(coalesce(p.display_name, '')), m.user_id)
                        from core.memberships m join core.profiles p on p.id = m.user_id, firm
                        where m.org_id = firm.id), '[]'::jsonb),
    'now', coalesce((select jsonb_agg(private.task_card(t) order by t.due_on nulls last, t.position, t.id)
                     from work.tasks t, today, c
                     where t.case_id = c.id and t.done_at is null and not t.by_one and t.due_on <= today.d), '[]'::jsonb),
    'one', coalesce((select jsonb_agg(private.task_card(t) order by t.due_on nulls last, t.position, t.id)
                     from work.tasks t, c where t.case_id = c.id and t.done_at is null and t.by_one), '[]'::jsonb),
    'next', coalesce((select jsonb_agg(private.task_card(t) order by t.due_on nulls last, t.position, t.id)
                      from work.tasks t, today, c
                      where t.case_id = c.id and t.done_at is null and not t.by_one
                        and (t.due_on is null or t.due_on > today.d)), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(private.task_card(x) order by x.done_at desc, x.id)
                      from (select t.* from work.tasks t, c where t.case_id = c.id and t.done_at is not null
                            order by t.done_at desc, t.id limit 5) x), '[]'::jsonb),
    'done_total', (select count(*) from work.tasks t, c where t.case_id = c.id and t.done_at is not null),
    'pops', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'trigger', p.trigger,
                                                          'steps', jsonb_array_length(p.steps))
                                       order by lower(p.name), p.id)
                      from work.pops p, firm
                      where p.org_id = firm.id and p.archived_at is null and p.trigger in ('manual', 'case_opened')),
                     '[]'::jsonb)
  ) end
$$;
