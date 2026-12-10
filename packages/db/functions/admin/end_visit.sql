-- The operator ends their visit (parity OP-017): the one write of a visit, in a transaction of its own that never
-- enters it (the server calls this without my_viewer, src/infra/db.ts), so it is the operator, at aal2, in the very
-- session the visit is bound to. Neither the person nor the operator leaves their own devices. Returns the firm
-- visited, or null when there was no visit to end.
create or replace function admin.end_visit() returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v record;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select sv.id, sv.org_id, sv.user_id into v
  from ops.support_visits sv
  where sv.operator_id = auth.uid() and sv.ended_at is null
  for update;
  if not found then
    return null;
  end if;
  update ops.support_visits sv
  set ended_at = greatest(sv.started_at, least(now(), sv.ends_at))
  where sv.id = v.id;
  perform private.record_audit('support.visit_ended', v.org_id, 'person', v.user_id::text,
    jsonb_build_object('visit', v.id));
  return v.org_id;
end
$$;
