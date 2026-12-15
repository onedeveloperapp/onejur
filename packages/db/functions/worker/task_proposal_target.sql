-- What the proposal of a task from a conversation reads (work.task_from_conversation; parity TR-A03): the firm's name,
-- the day in Brasília, the newest open case of who writes (number, stage, area), the last twenty messages with who
-- wrote each, the team's last ten notes and the conversation's open tasks' titles, so it does not propose one again.
-- Null when the proposal does not wait.
create or replace function worker.task_proposal_target(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', x.org_id,
    'escritorio', (select f.name from core.firms f where f.id = x.org_id),
    'hoje', private.brasilia_today()::text,
    'caso', (select jsonb_build_object('numero', k.number, 'etapa', k.stage, 'area', a.name)
             from cases.parties p join cases.cases k on k.id = p.case_id
             left join core.firm_areas a on a.id = k.area_id
             where p.person_id = c.person_id and k.stage not in ('closed', 'refused')
             order by k.opened_at desc limit 1),
    'mensagens', coalesce((select jsonb_agg(m.m order by m.at) from (
        select g.created_at as at,
               jsonb_build_object('de', case g.author when 'client' then 'cliente' when 'onejur' then 'onejur'
                                                      else 'escritorio' end,
                                  'texto', coalesce(g.body, '[' || g.kind || ']')) as m
        from msg.messages g where g.conversation_id = c.id
        order by g.created_at desc limit 20) m), '[]'::jsonb),
    'notas', coalesce((select jsonb_agg(n.body order by n.created_at) from (
        select o.body, o.created_at from msg.notes o where o.conversation_id = c.id
        order by o.created_at desc limit 10) n), '[]'::jsonb),
    'tarefas_abertas', coalesce((select jsonb_agg(t.title order by t.created_at)
                                 from work.tasks t where t.conversation_id = c.id and t.done_at is null), '[]'::jsonb))
  from work.task_proposals x
  join msg.conversations c on c.id = x.conversation_id
  where x.id = p_id and x.status = 'waiting'
$$;
