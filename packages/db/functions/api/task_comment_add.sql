-- A person of the firm comments a task (parity TR-030): 1 to 2.000 letters, naming up to ten colleagues with @, each
-- told on their bell with a link to the task (never the comment's words on the bell). On the task's history and the
-- trail with ids only. Returns the comment.
create or replace function api.task_comment_add(p_task uuid, p_body text, p_mentions uuid[]) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.task_actor();
  t work.tasks;
  v_body text := btrim(coalesce(p_body, ''));
  v_mentions uuid[];
  v_id uuid;
  v_user uuid;
begin
  select * into t from work.tasks x where x.id = p_task and x.org_id = firm;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'comment' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct m.user_id), '{}') into v_mentions
  from core.memberships m
  where m.org_id = firm and m.user_id = any (coalesce(p_mentions, '{}')) and m.user_id <> auth.uid();
  if cardinality(v_mentions) > 10 then
    raise exception 'mentions' using errcode = '22023';
  end if;
  insert into work.task_comments (org_id, task_id, author_id, body, mentions)
  values (firm, t.id, auth.uid(), v_body, v_mentions)
  returning id into v_id;
  foreach v_user in array v_mentions loop
    perform private.notify(v_user, firm, 'work.task_mention', 'tarefas.bell.mention', 'task_comment:' || v_id::text,
      '{}'::jsonb, '/tarefas?tarefa=' || t.id::text);
  end loop;
  perform private.task_event(t.id, firm, 'task.comment', jsonb_build_object('comment', v_id,
    'mentions', cardinality(v_mentions)));
  perform private.record_audit('work.task_commented', firm, 'task', t.id::text,
    jsonb_build_object('mentions', cardinality(v_mentions)));
  return v_id;
end
$$;
