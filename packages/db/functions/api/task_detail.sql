-- One task for its panel (parity TR-030): the card, its notes, its column and stage, what it waits for, the deadline it
-- serves, its checklist, its comments with who wrote them and whom they named, and its history (the newest 50 lines),
-- with whether the person may delete it. Null when it is not of the person's firm.
create or replace function api.task_detail(p_task uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when private.task_reader() is null then null else (
    select private.task_card(t) || jsonb_build_object(
      'notes', t.notes,
      'one_message', t.own_message,
      'stage', (select c.stage from work.task_columns c where c.id = t.column_id),
      'created_at', t.created_at,
      'created_by', (select nullif(btrim(p.display_name), '') from core.profiles p where p.id = t.created_by),
      'can_delete', not t.by_one and (t.created_by = auth.uid() or private.decides()),
      'waits_for', (select jsonb_build_object('id', w.id, 'title', w.title, 'done', w.done_at is not null)
                    from work.tasks w where w.id = t.waits_for),
      'deadline', (select jsonb_build_object('id', d.id, 'title', d.title, 'due_on', d.confirmed_on::text)
                   from lawsuits.deadlines d where d.id = t.deadline_id),
      'checklist', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'text', i.text, 'done', i.done_at is not null)
                                              order by i.position, i.id)
                             from work.task_checklist_items i where i.task_id = t.id), '[]'::jsonb),
      'comments', coalesce((select jsonb_agg(jsonb_build_object(
                                     'id', m.id, 'body', m.body, 'at', m.created_at, 'mine', m.author_id = auth.uid(),
                                     'author', (select nullif(btrim(p.display_name), '') from core.profiles p
                                                where p.id = m.author_id),
                                     'mentions', coalesce((select jsonb_agg(nullif(btrim(p.display_name), ''))
                                                           from core.profiles p where p.id = any (m.mentions)),
                                                          '[]'::jsonb))
                                   order by m.created_at, m.id)
                            from work.task_comments m where m.task_id = t.id), '[]'::jsonb),
      'events', coalesce((select jsonb_agg(jsonb_build_object(
                                   'kind', e.kind, 'at', e.at, 'actor_type', e.actor_type, 'detail', e.detail,
                                   'actor', (select nullif(btrim(p.display_name), '') from core.profiles p
                                             where p.id = e.actor_id))
                                 order by e.at desc, e.id desc)
                          from (select * from ops.entity_events e
                                where e.entity_type = 'task' and e.entity_id = t.id::text and e.org_id = t.org_id
                                order by e.at desc, e.id desc limit 50) e), '[]'::jsonb))
    from work.tasks t
    where t.id = p_task and t.org_id = private.task_reader()
  ) end
$$;
