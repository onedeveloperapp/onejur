-- A person's weekly summary of a week, reserved before it is sent, once (parity TR-080): with something to say, the
-- notice waits for ops.email_send; with nothing (an empty week sends nothing), it is kept as skipped, so the week's
-- next rounds ask nothing more of that person. 'queued', 'nothing', or 'already' when the week's turn was taken.
create or replace function worker.weekly_digest_reserve(p_org uuid, p_user uuid, p_week date, p_empty boolean)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  v_id := private.notice_reserve('work.weekly_digest', p_org, 'email', 'person', p_user::text, p_user::text,
    p_week::text, jsonb_build_object('week', p_week));
  if v_id is null then
    return 'already';
  end if;
  if coalesce(p_empty, true) then
    update ops.outbound_notices set state = 'skipped', reason = 'nothing' where id = v_id;
    return 'nothing';
  end if;
  perform private.enqueue('ops.email_send', v_id::text, p_org);
  return 'queued';
end
$$;
