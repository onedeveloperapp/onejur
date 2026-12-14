-- What reading a court's screen for the extension reads (parity TB-099): the screen and what was done there, the system,
-- whether OneJur learns it, and what the robot types for the lawsuit (worker.screen_to_send), whose values the AI never
-- sees. Null for a plan already answered.
create or replace function worker.screen_plan_target(p_plan uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', p.org_id, 'submission', p.submission_id, 'screen', p.screen, 'done', p.done,
    'path', p.path, 'learning', s.learning, 'system', private.screen_key_of(b.system_key),
    'to_send', worker.screen_to_send(s.id))
  from filing.screen_plans p
  join filing.submissions s on s.id = p.submission_id
  join filing.batches b on b.id = s.batch_id
  where p.id = p_plan and p.status = 'waiting'
$$;
