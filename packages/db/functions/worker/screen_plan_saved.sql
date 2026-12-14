-- The answer to a court's screen the extension asked OneJur to read: the plan, or why there is none; and the readings
-- older than a day forgotten.
create or replace function worker.screen_plan_saved(p_plan uuid, p_answer jsonb, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update filing.screen_plans set plan = p_answer, done_at = now(),
    status = case when p_answer is null then 'failed' else 'done' end,
    failure = case when p_answer is null then left(coalesce(p_failure, 'no_plan'), 40) end
  where id = p_plan and status = 'waiting';
  delete from filing.screen_plans where created_at < now() - interval '1 day';
  return case when p_answer is null then 'failed' else 'done' end;
end
$$;
