-- The operator opens a support visit to one person (parity OP-017, OP-013 "Entrar como"), at aal2, with a reason of 8
-- to 500 characters the person reads on their bell: never to themself, never to another operator, only to a person of
-- a firm whose authorization is open now (OP-018), and the visit keeps under which authorization it came. It lasts the
-- platform's minutes (support_visit_minutes, at most 480) and is bound to the operator's verified session, so the
-- next request of that session reads as the person in a read-only transaction (private.visit_enter). One visit at a
-- time: one left open by another session of the operator ends here. Returns the visit's id.
create or replace function admin.open_visit(p_user uuid, p_reason text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  minutes integer := least(greatest(coalesce(((select private.knobs()) ->> 'support_visit_minutes')::integer, 30), 1), 480);
  firm uuid;
  allowed uuid;
  made uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(reason) not between 8 and 500 then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  if p_user is null or p_user = me then
    raise exception 'visit_self' using errcode = '42501';
  end if;
  if exists (select 1 from ops.operators o where o.user_id = p_user and o.removed_at is null) then
    raise exception 'visit_operator' using errcode = '42501';
  end if;
  select m.org_id into firm from core.memberships m where m.user_id = p_user;
  if firm is null then
    raise exception 'visit_no_firm' using errcode = 'P0002';
  end if;
  select a.id into allowed
  from core.support_authorizations a
  where a.org_id = firm and a.ended_at is null and a.ends_at > now();
  if allowed is null then
    raise exception 'support_not_authorized' using errcode = '42501';
  end if;
  update ops.support_visits v
  set ended_at = greatest(v.started_at, least(now(), v.ends_at))
  where v.operator_id = me and v.ended_at is null;
  insert into ops.support_visits (operator_id, operator_session, user_id, org_id, authorization_id, reason, ends_at)
  values (me, session, p_user, firm, allowed, reason, now() + make_interval(mins => minutes))
  returning id into made;
  -- The visit's end is a kept instant: ops.support_visit_lapse closes the row then (no firm on the job: the operator
  -- enqueues for no firm of their own).
  perform private.enqueue('ops.support_visit_lapse', made::text, null, '{}'::jsonb, now() + make_interval(mins => minutes));
  perform private.record_audit('support.visit_started', firm, 'person', p_user::text,
    jsonb_build_object('visit', made, 'reason', reason, 'minutes', minutes));
  perform private.notify(p_user, firm, 'suporte', 'identidade.support_visit_started', 'visit:' || made::text,
    jsonb_build_object('reason', reason), '/settings/suporte');
  return made;
end
$$;
