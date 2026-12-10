-- The entry of a support visit (docs/PLANO.md 4.2, "A visita de suporte"; parity OP-017), the first thing my_viewer
-- does: when the signed-in session is an operator's, at aal2, alive, with a live visit bound to that very session, the
-- transaction turns read only for good (Postgres refuses every write from here on, in every function and table) and
-- takes the claims of the person visited, with the operator's session and the visit's id; app.visit marks it, and
-- the trail stamps anything it would write as support. Derived here once per request, never from a cookie or a
-- parameter. Returns the visit's id, or null when the request is no visit.
create or replace function private.visit_enter() returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v record;
begin
  if current_setting('app.visit', true) = 'on' then
    return nullif(current_setting('app.visit_id', true), '')::uuid;
  end if;
  if me is null or session is null or coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    return null;
  end if;
  select sv.id, sv.user_id, sv.ends_at into v
  from ops.support_visits sv
  where sv.operator_id = me and sv.operator_session = session and sv.ended_at is null and sv.ends_at > now();
  if not found or not private.is_operator() or not private.session_alive() then
    return null;
  end if;
  perform set_config('transaction_read_only', 'on', true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v.user_id, 'role', 'authenticated', 'aal', 'aal2', 'session_id', session, 'visit', v.id)::text,
    true);
  perform set_config('app.visit', 'on', true);
  perform set_config('app.visit_id', v.id::text, true);
  perform set_config('app.visit_ends', v.ends_at::text, true);
  perform set_config('app.operator', '', true);
  return v.id;
end
$$;
