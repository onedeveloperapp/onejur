-- A support visit reached its minutes with the operator still in it (ops.support_visit_lapse, keyed by the visit): the
-- row closes at its own end, and the firm's list of visits moves by the table's mark. The visit already read nothing
-- as live past its end (private.visit_enter); this only keeps the row true. Answers what it did.
create or replace function worker.support_visit_lapse(p_id uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v ops.support_visits;
begin
  select * into v from ops.support_visits x where x.id = p_id for update;
  if not found or v.ended_at is not null then
    return 'nothing';
  end if;
  if v.ends_at > now() then
    perform private.enqueue('ops.support_visit_lapse', v.id::text, null, '{}'::jsonb, v.ends_at);
    return 'not_due';
  end if;
  update ops.support_visits set ended_at = v.ends_at where id = v.id;
  perform private.record_audit('support.visit_lapsed', v.org_id, 'person', v.user_id::text,
    jsonb_build_object('visit', v.id));
  return 'lapsed';
end
$$;
