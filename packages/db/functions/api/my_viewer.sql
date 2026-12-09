-- The first statement of every request (docs/PLANO.md 4.3): who reads, checked against the database. It answers ok or
-- a code, never "a person without a firm" by mistake: no_session (no verified claims), session_ended (signed out,
-- banned or past its end), factor_due (a verified factor and a session that did not use it), no_firm (a person who
-- has not founded or joined a firm yet) or ok. On ok it writes the firm into the transaction (app.firm), which
-- private.firm() reads once per query from then on, and says how many things wait for the person (waiting). F1 adds
-- the modules, the operator, the books' level, the steps due and the tier; the visit of support comes with the
-- operator.
drop function if exists api.my_viewer();
create function api.my_viewer()
returns table (
  ok boolean,
  code text,
  user_id uuid,
  org_id uuid,
  role core.firm_role,
  firm_function core.firm_function,
  aal text,
  factor_due boolean,
  waiting int
)
language plpgsql volatile
as $$
declare
  uid uuid := auth.uid();
  level text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  due boolean;
  m record;
begin
  if uid is null then
    return query select false, 'no_session', null::uuid, null::uuid, null::core.firm_role, null::core.firm_function, null::text, null::boolean, null::int;
    return;
  end if;
  if not private.session_alive() then
    return query select false, 'session_ended', uid, null::uuid, null::core.firm_role, null::core.firm_function, level, null::boolean, null::int;
    return;
  end if;
  due := level <> 'aal2' and private.has_verified_factor();
  if due then
    return query select false, 'factor_due', uid, private.firm_of_user(), null::core.firm_role, null::core.firm_function, level, true, null::int;
    return;
  end if;
  select ms.org_id, ms.role, ms.firm_function into m from core.memberships ms where ms.user_id = uid;
  if not found then
    return query select true, 'no_firm', uid, null::uuid, null::core.firm_role, null::core.firm_function, level, false, 0;
    return;
  end if;
  perform set_config('app.firm', m.org_id::text, true);
  -- The count the header shows, from the same rows as the list (api.my_attention).
  return query select true, 'ok', uid, m.org_id, m.role, m.firm_function, level, false, (select count(*)::int from api.my_attention());
end
$$;
