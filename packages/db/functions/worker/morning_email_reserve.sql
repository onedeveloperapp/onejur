-- A person's e-mail of the morning of a day, reserved before it is sent, once (parity TR-044): with something to say,
-- the notice waits for ops.email_send; with nothing, it is kept as skipped, so the day's next rounds ask nothing more
-- of that person. 'queued', 'nothing', or 'already' when the day's turn was taken.
create or replace function worker.morning_email_reserve(p_org uuid, p_user uuid, p_day date, p_count int)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  v_id := private.notice_reserve('work.morning_email', p_org, 'email', 'person', p_user::text, p_user::text,
    p_day::text, jsonb_build_object('day', p_day, 'count', greatest(coalesce(p_count, 0), 0)));
  if v_id is null then
    return 'already';
  end if;
  if coalesce(p_count, 0) <= 0 then
    update ops.outbound_notices set state = 'skipped', reason = 'nothing' where id = v_id;
    return 'nothing';
  end if;
  perform private.enqueue('ops.email_send', v_id::text, p_org);
  return 'queued';
end
$$;
