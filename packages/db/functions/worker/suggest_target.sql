-- What the suggested answer reads (msg.suggest; parity AT-037): the firm's name, the first name of who writes, their
-- newest open case (number, stage, area), the last twenty messages with who wrote each, and the team's last ten notes.
-- Null when the suggestion does not wait.
create or replace function worker.suggest_target(p_suggestion uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', s.org_id,
    'escritorio', (select f.name from core.firms f where f.id = s.org_id),
    'primeiro_nome', coalesce((select split_part(btrim(p.full_name), ' ', 1) from core.people p where p.id = c.person_id),
                              split_part(btrim(coalesce(c.profile_name, '')), ' ', 1)),
    'caso', (select jsonb_build_object('numero', k.number, 'etapa', k.stage, 'problema', a.name)
             from cases.parties x join cases.cases k on k.id = x.case_id
             left join core.firm_areas a on a.id = k.area_id
             where x.person_id = c.person_id and k.stage not in ('closed', 'refused')
             order by k.opened_at desc limit 1),
    'mensagens', coalesce((select jsonb_agg(x.m order by x.at) from (
        select m.created_at as at,
               jsonb_build_object('de', case m.author when 'client' then 'cliente' when 'onejur' then 'onejur'
                                                    else 'escritorio' end,
                                  'texto', coalesce(m.body, '[' || m.kind || ']')) as m
        from msg.messages m where m.conversation_id = c.id
        order by m.created_at desc limit 20) x), '[]'::jsonb),
    'notas', coalesce((select jsonb_agg(x.body order by x.created_at) from (
        select n.body, n.created_at from msg.notes n where n.conversation_id = c.id
        order by n.created_at desc limit 10) x), '[]'::jsonb))
  from msg.suggestions s
  join msg.conversations c on c.id = s.conversation_id
  where s.id = p_suggestion and s.status = 'waiting'
$$;
