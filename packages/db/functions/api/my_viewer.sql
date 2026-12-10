-- The first statement of every request (docs/PLANO.md 4.3): who reads, checked against the database. It answers ok or
-- a code, never "a person without a firm" by mistake: no_session (no verified claims), session_ended (signed out,
-- banned or past its end), factor_due (a verified factor and a session that did not use it), factor_missing (no
-- verified factor yet: every person registers one before founding or joining a firm, D3), no_firm (a person who has
-- not founded or joined a firm yet; an operator, who belongs to none on purpose, is told by operator) or ok. On ok it
-- writes the firm into the transaction (app.firm), which private.firm() reads once per query from then on, and says
-- how many things wait for the person (waiting). First of all it asks whether the request is a support visit
-- (private.visit_enter): then the transaction is read only and everything after reads as the person visited, and
-- visit and visit_ends_at say so (parity OP-017); the operator in a visit is no operator. Later parts of F1 add the
-- modules, the books' level, the steps due and the tier.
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
  operator boolean,
  waiting int,
  visit uuid,
  visit_ends_at timestamptz
)
language plpgsql volatile
as $$
declare
  visit_id uuid := private.visit_enter();
  ends timestamptz := case when visit_id is not null then nullif(current_setting('app.visit_ends', true), '')::timestamptz end;
  uid uuid := auth.uid();
  level text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  m record;
begin
  if uid is null then
    return query select false, 'no_session', null::uuid, null::uuid, null::core.firm_role, null::core.firm_function,
      null::text, null::boolean, null::boolean, null::int, null::uuid, null::timestamptz;
    return;
  end if;
  if not private.session_alive() then
    return query select false, 'session_ended', uid, null::uuid, null::core.firm_role, null::core.firm_function,
      level, null::boolean, null::boolean, null::int, visit_id, ends;
    return;
  end if;
  if level <> 'aal2' then
    return query select false, case when private.has_verified_factor() then 'factor_due' else 'factor_missing' end,
      uid, null::uuid, null::core.firm_role, null::core.firm_function, level, true, null::boolean, null::int,
      visit_id, ends;
    return;
  end if;
  select ms.org_id, ms.role, ms.firm_function into m from core.memberships ms where ms.user_id = uid;
  if not found then
    return query select true, 'no_firm', uid, null::uuid, null::core.firm_role, null::core.firm_function, level,
      false, visit_id is null and private.is_operator(), 0, visit_id, ends;
    return;
  end if;
  perform set_config('app.firm', m.org_id::text, true);
  -- The count the header shows, from the same rows as the list (api.my_attention).
  return query select true, 'ok', uid, m.org_id, m.role, m.firm_function, level, false, false,
    (select count(*)::int from api.my_attention()), visit_id, ends;
end
$$;
