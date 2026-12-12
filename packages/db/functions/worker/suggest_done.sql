-- The suggested answer written (msg.suggest; parity AT-037), with whether the rules on advertising flagged it; or the
-- suggestion closed as failed with why. Written once, only while it waits.
create or replace function worker.suggest_done(p_suggestion uuid, p_body text, p_flagged boolean, p_code text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_body text := nullif(left(btrim(coalesce(p_body, '')), 1500), '');
begin
  update msg.suggestions s
  set status = case when p_code is null and v_body is not null then 'done' else 'failed' end,
      body = case when p_code is null then v_body end,
      flagged = coalesce(p_flagged, false),
      code = case when p_code is null and v_body is not null then null
                  when p_code ~ '^[a-z0-9_.-]{1,64}$' then p_code else 'empty' end,
      finished_at = now()
  where s.id = p_suggestion and s.status = 'waiting';
  return found;
end
$$;
