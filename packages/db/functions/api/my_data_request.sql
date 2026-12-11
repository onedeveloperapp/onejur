-- Where the person's request to delete their account stands (parity ID-A13), for "Seus dados": the last one that was
-- not withdrawn, and what a deletion would take: whether the firm goes with them (they are its only person) or it
-- stops on their being its titular with other people; and the days a request waits at most.
create or replace function api.my_data_request() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  firm uuid := private.firm();
  others int := 0;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  select count(*)::int into others from core.memberships m where m.org_id = firm and m.user_id <> uid;
  return jsonb_build_object(
    'request', (
      select jsonb_build_object('state', q.state, 'asked_at', q.asked_at, 'due_at', q.due_at, 'closed_at', q.closed_at,
                                'answer', q.answer)
      from core.person_data_requests q
      where q.user_id = uid and q.state in ('open', 'declined')
      order by q.asked_at desc limit 1),
    'days', greatest(coalesce((private.knobs() ->> 'person_request_days')::int, 15), 1),
    'firm', (select f.name from core.firms f where f.id = firm),
    'goes', firm is not null and others = 0,
    'owns_others', others > 0 and exists (
      select 1 from core.memberships m where m.org_id = firm and m.user_id = uid and m.role = 'owner')
  );
end
$$;
