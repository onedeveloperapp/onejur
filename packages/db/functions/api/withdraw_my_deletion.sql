-- The person gives up the deletion they asked for (parity ID-A13): the open request closes, and what they wrote on it
-- goes. Returns withdrawn, or none when no request is open.
create or replace function api.withdraw_my_deletion() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  update core.person_data_requests q
  set state = 'withdrawn', closed_at = now(), closed_by = uid, note = null
  where q.user_id = uid and q.state = 'open';
  if not found then
    return 'none';
  end if;
  perform private.record_audit('core.deletion_withdrawn', private.firm(), 'person', uid::text);
  return 'withdrawn';
end
$$;
