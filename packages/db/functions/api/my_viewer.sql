-- The first statement of every request (docs/PLANO.md 4.3): who reads, checked against the database. It answers ok or
-- a code, never "a person without a firm" by mistake: no_session (no verified claims), session_ended (signed out,
-- banned or past its end), factor_due (a verified factor and a session that did not use it), factor_missing (no
-- verified factor yet: every person registers one before founding or joining a firm, D3), no_firm (a person who has
-- not founded or joined a firm yet; an operator, who belongs to none on purpose, is told by operator) or ok. On ok it
-- writes the firm into the transaction (app.firm), which private.firm() reads once per query from then on, and says
-- how many things wait for the person (waiting). First of all it asks whether the request is a support visit
-- (private.visit_enter): then the transaction is read only and everything after reads as the person visited, and
-- visit and visit_ends_at say so (parity OP-017); the operator in a visit is no operator. setup says which setup opens
-- in place of the home (parity ID-027, ID-029): firm, for who manages the firm, while the firm's setup was never
-- answered or their own WhatsApp is missing; person, for anybody else, while their WhatsApp is missing (required: the
-- owner, 2026-11-14) or they never answered their own setup and something of it is owed. terms_due says the person
-- owes the acceptance of a legal text in force (parity ID-A01; never asked of an operator, nor in a visit);
-- waiting_late how many of the waiting are past their time (the bell turns red; TR-012); books the level the person
-- reads the firm's books at (FI-001: none, costs, view, operate, configure; none in a visit) and books_open whether
-- the firm opened them (F10); numbers and control whether the person reads the firm's numbers and the control of its
-- cases (F11: private.gestao_reads_numbers, private.gestao_reads_control), so the menu offers only what opens. Later
-- parts add the modules and the tier.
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
  visit_ends_at timestamptz,
  setup text,
  terms_due boolean,
  waiting_late int,
  books text,
  books_open boolean,
  numbers boolean,
  control boolean
)
language plpgsql volatile
as $$
declare
  visit_id uuid := private.visit_enter();
  ends timestamptz := case when visit_id is not null then nullif(current_setting('app.visit_ends', true), '')::timestamptz end;
  uid uuid := auth.uid();
  level text := coalesce(auth.jwt() ->> 'aal', 'aal1');
  m record;
  v_setup text;
begin
  if uid is null then
    return query select false, 'no_session', null::uuid, null::uuid, null::core.firm_role, null::core.firm_function,
      null::text, null::boolean, null::boolean, null::int, null::uuid, null::timestamptz, null::text, null::boolean,
      null::int, null::text, null::boolean, null::boolean, null::boolean;
    return;
  end if;
  if not private.session_alive() then
    return query select false, 'session_ended', uid, null::uuid, null::core.firm_role, null::core.firm_function,
      level, null::boolean, null::boolean, null::int, visit_id, ends, null::text, null::boolean, null::int,
      null::text, null::boolean, null::boolean, null::boolean;
    return;
  end if;
  if level <> 'aal2' then
    return query select false, case when private.has_verified_factor() then 'factor_due' else 'factor_missing' end,
      uid, null::uuid, null::core.firm_role, null::core.firm_function, level, true, null::boolean, null::int,
      visit_id, ends, null::text, null::boolean, null::int, null::text, null::boolean, null::boolean, null::boolean;
    return;
  end if;
  select ms.org_id, ms.role, ms.firm_function, ms.setup_answered_at,
         exists (select 1 from core.person_settings ps where ps.user_id = uid and ps.whatsapp is not null) as whatsapp,
         exists (select 1 from core.bar_registrations b where b.user_id = uid) as registered
    into m
  from core.memberships ms
  where ms.user_id = uid;
  if not found then
    return query select true, 'no_firm', uid, null::uuid, null::core.firm_role, null::core.firm_function, level,
      false, visit_id is null and private.is_operator(), 0, visit_id, ends, null::text,
      visit_id is null and not private.is_operator() and private.terms_owed(uid), 0, null::text, null::boolean,
      false, false;
    return;
  end if;
  perform set_config('app.firm', m.org_id::text, true);
  -- Read once the firm is in the transaction, under the firm's policy.
  v_setup := case
    when m.role in ('owner', 'admin') then
      case when not m.whatsapp
             or (select f.setup_answered_at from core.firms f where f.id = m.org_id) is null then 'firm' end
    when not m.whatsapp
      or (m.setup_answered_at is null and m.firm_function in ('socio', 'advogado') and not m.registered) then 'person'
  end;
  -- The count the header shows, from the same rows as the list (api.my_attention).
  return query select true, 'ok', uid, m.org_id, m.role, m.firm_function, level, false, false,
    (select count(*)::int from api.my_attention() w where w.counts), visit_id, ends, v_setup,
    visit_id is null and private.terms_owed(uid),
    (select count(*)::int from api.my_attention() w
     where w.counts and (w.late_at <= now()
                         or w.due_at < (date_trunc('day', now() at time zone 'America/Sao_Paulo')
                                        at time zone 'America/Sao_Paulo'))),
    private.finance_level(),
    private.finance_opened_on(m.org_id) is not null,
    private.gestao_reads_numbers(),
    private.gestao_reads_control();
end
$$;
