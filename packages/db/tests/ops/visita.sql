-- The support visit and the firm's authorization (docs/PLANO.md 4.2; parity OP-017, OP-018), with two firms: who
-- manages a firm, or decides for it, lets the support in and ends it, a member may not; the operator opens a visit
-- only to a person of a firm that allowed it, never to themself, another operator or someone with no firm, and the
-- person is told on the bell; while the visit lives, the operator's session reads as the person in a transaction that
-- Postgres keeps read only, so no table takes a row and no function of admin answers; another session of the
-- operator is no visit; the visit outlives the end of the authorization but not its own minutes; the operator ends
-- it in a transaction that never enters it; and the firm reads its visits, never the operator's name, while firm B
-- reads none of A's.
select plan(55);

-- Whether an insert into a table is refused because the transaction is read only (SQLSTATE 25006), which Postgres
-- checks before the policies and the grants.
create or replace function tests.refused_in_visit(t text) returns boolean
language plpgsql as $$
begin
  execute format('insert into %s default values', t);
  return false;
exception
  when sqlstate '25006' then return true;
  -- A schema no role reaches (custody, the vault's seals) refuses the name before the transaction is asked.
  when sqlstate '42501' then return not has_schema_privilege(split_part(t, '.', 1), 'usage');
  when others then return false;
end
$$;
grant execute on function tests.refused_in_visit(text) to public;

select tests.two_firms();
select tests.operator();
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'advogado');
select tests.keep('alone', tests.person('sem.escritorio'));
select tests.keep('other_operator', tests.person('outra.operadora'));
insert into ops.operators (user_id) values (tests.id('other_operator'));
select tests.member(tests.id('firm_b'), tests.id('other_operator'), 'advogado');

-- The firm's authorization.
select tests.sign_out();
select tests.sign_in(tests.id('member_a'));
select api.my_viewer();
select throws_ok($$ select api.grant_support_access(24, '') $$, '42501', 'not_allowed',
  'a member who does not manage the firm may not let the support in');
select is((api.support_access() ->> 'manages')::boolean, false, 'and reads that they may not');

select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select api.my_viewer();
select throws_ok($$ select api.grant_support_access(0, '') $$, '22023', 'hours_invalid', 'at least one hour');
select throws_ok($$ select api.grant_support_access(169, '') $$, '22023', 'hours_invalid',
  'at most the hours the platform allows');
select throws_ok($$ select api.grant_support_access(24, repeat('a', 301)) $$, '22023', 'note_invalid',
  'a note of up to 300 characters');
select ok((select g between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
  from (select api.grant_support_access(24, 'Para ver o erro da agenda') as g) x),
  'the titular lets the support in for a day');
select ok(api.grant_support_access(2, '') < now() + interval '3 hours', 'and a new one replaces it');
select is(api.support_access() -> 'live' ->> 'granted_by', 'Pessoa A', 'the firm reads who let the support in');
select ok((api.support_access() -> 'live' ->> 'until')::timestamptz < now() + interval '3 hours',
  'and until when');

select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select api.my_viewer();
select ok(api.support_access() -> 'live' = 'null'::jsonb, 'firm B never reads that A let the support in');

select tests.sign_out();
select is((select count(*)::int from core.support_authorizations where org_id = tests.id('firm_a') and ended_at is null),
  1, 'one authorization open at a time');
select is((select count(*)::int from ops.audit_events where action = 'support.access_granted' and actor_type = 'person'),
  2, 'each on the record, by a person');

-- Opening a visit.
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.open_visit(tests.id('member_a'), 'Ver o erro da agenda') $$, '42501', 'not_operator',
  'an operator at aal1 opens no visit');
select tests.sign_out();
select tests.keep('op_session', tests.as_operator());
select throws_ok($$ select admin.open_visit(tests.id('person_b'), 'Ver o erro da agenda') $$, '42501',
  'support_not_authorized', 'never to a person of a firm that did not let the support in');
select throws_ok($$ select admin.open_visit(tests.id('member_a'), 'curta') $$, '22023', 'reason_invalid',
  'a reason under eight characters is refused');
select throws_ok($$ select admin.open_visit(tests.id('operator'), 'Ver o erro da agenda') $$, '42501', 'visit_self',
  'never to themself');
select throws_ok($$ select admin.open_visit(tests.id('other_operator'), 'Ver o erro da agenda') $$, '42501',
  'visit_operator', 'never to another operator');
select throws_ok($$ select admin.open_visit(tests.id('alone'), 'Ver o erro da agenda') $$, 'P0002', 'visit_no_firm',
  'never to a person with no firm');
select ok(tests.keep('visit', admin.open_visit(tests.id('member_a'), 'Ver o erro da agenda')) is not null,
  'the operator opens a visit to a person of a firm that allowed it');
select ok(admin.firm_account(tests.id('firm_a')) -> 'support' ->> 'until' is not null,
  'the dossier says the firm lets the support in');

select tests.sign_out();
select is((select message_key from msg.notifications where user_id = tests.id('member_a') and kind = 'suporte'),
  'identidade.support_visit_started', 'the person is told on the bell');
select is((select metadata ->> 'reason' from ops.audit_events where action = 'support.visit_started'
  and actor_type = 'operator'), 'Ver o erro da agenda', 'the visit is on the record, by the operator, with its reason');

-- The visit, as the server makes a request of the operator's session: the claims, then my_viewer.
select tests.claims(tests.id('operator'), tests.id('op_session'));
savepoint visita;
select is((select user_id from api.my_viewer()), tests.id('member_a'), 'the request reads as the person visited');
select is((select org_id from api.my_viewer()), tests.id('firm_a'), 'in their firm');
select is((select visit from api.my_viewer()), tests.id('visit'), 'and says it is a visit');
select is((select operator from api.my_viewer()), false, 'the operator in a visit is no operator');
select is(current_setting('transaction_read_only'), 'on', 'the transaction is read only from then on');
select is((select count(*)::int from core.memberships), 2, 'the person''s firm is what the visit reads');
select throws_ok($$ select api.set_my_news(false) $$, '25006', null, 'a command of the person is refused');
select is_empty($$
  select t from (
    select format('%I.%I', n.nspname, c.relname) as t
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and not c.relispartition
      and n.nspname in ('core', 'billing', 'custody', 'cases', 'docs', 'lawsuits', 'filing', 'msg', 'work', 'fin',
        'mkt', 'site', 'pub', 'ai', 'ref', 'ops', 'pax', 'analytics', 'test')
  ) x
  where not tests.refused_in_visit(x.t)
$$, 'no table of the catalog takes a row in a visit');
select set_config('role', 'operator', true);
select set_config('app.operator', 'on', true);
select throws_ok($$ select admin.firms('all', '', 1) $$, '42501', 'not_operator', 'no function of admin answers in a visit');
rollback to savepoint visita;
select is(current_setting('transaction_read_only'), 'off', '(the test goes on after the visit)');

-- Another session of the operator is no visit.
select tests.sign_out();
select tests.sign_in(tests.id('operator'));
select is((select visit from api.my_viewer()), null, 'another session of the operator is no visit');

-- The visit outlives the end of the authorization.
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select api.my_viewer();
select is(api.end_support_access(), 'ended', 'the titular ends the support''s access');
select tests.sign_out();
select tests.claims(tests.id('operator'), tests.id('op_session'));
savepoint depois;
select is((select visit from api.my_viewer()), tests.id('visit'), 'the visit going on keeps its own minutes');
rollback to savepoint depois;

-- The operator ends it, in a transaction that never enters it.
select tests.sign_out();
select tests.claims(tests.id('operator'), tests.id('op_session'));
select set_config('role', 'operator', true);
select set_config('app.operator', 'on', true);
select is(admin.end_visit(), tests.id('firm_a'), 'the operator ends the visit and is told the firm');
select is(admin.end_visit(), null, 'there is no visit left to end');
select tests.sign_out();
select tests.claims(tests.id('operator'), tests.id('op_session'));
select is((select operator from api.my_viewer()), true, 'the session is the operator''s again');

-- A visit past its minutes is no visit.
select tests.sign_out();
insert into ops.support_visits (operator_id, operator_session, user_id, org_id, reason, started_at, ends_at)
values (tests.id('operator'), tests.id('op_session'), tests.id('member_a'), tests.id('firm_a'), 'Uma visita antiga',
  now() - interval '2 hours', now() - interval '1 hour');
select tests.claims(tests.id('operator'), tests.id('op_session'));
select is((select visit from api.my_viewer()), null, 'a visit past its minutes is no visit');

-- What the firm reads of its visits.
select tests.sign_out();
select tests.sign_in(tests.id('member_a'));
select api.my_viewer();
select is(jsonb_array_length(api.support_access() -> 'visits'), 2, 'the firm reads its visits');
select is(api.support_access() -> 'visits' -> 0 ->> 'reason', 'Ver o erro da agenda', 'with the reason');
select ok(api.support_access()::text !~* 'operadora', 'never the operator''s name');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select api.my_viewer();
select is(jsonb_array_length(api.support_access() -> 'visits'), 0, 'firm B reads none of A''s visits');

-- ---------- The ends, kept as instants ----------

select tests.sign_out();
select is(
  (select count(*)::int from ops.jobs j join core.support_authorizations a on a.id::text = j.key
   where j.kind = 'core.support_access_lapse' and j.run_at = a.ends_at and a.org_id = tests.id('firm_a')),
  2, 'each authorization''s end is a job at its instant'
);
select ok(
  exists (select 1 from ops.jobs j join ops.support_visits v on v.id::text = j.key
          where j.kind = 'ops.support_visit_lapse' and v.id = tests.id('visit') and j.run_at = v.ends_at and j.org_id is null),
  'and each visit''s end, with no firm on the job'
);
select is(
  worker.support_access_lapse((select id from core.support_authorizations where org_id = tests.id('firm_a')
                               order by ends_at limit 1)),
  'nothing', 'an access already ended is left as it was'
);
insert into core.support_authorizations (org_id, granted_by, ends_at)
values (tests.id('firm_b'), tests.id('person_b'), now() + interval '1 hour');
select tests.keep('access_b', (select id from core.support_authorizations where org_id = tests.id('firm_b')));
select is(worker.support_access_lapse(tests.id('access_b')), 'not_due', 'an access before its end waits for it');
update core.support_authorizations set granted_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'
where id = tests.id('access_b');
select is(worker.reconcile_support_access_lapse(), 0, 'with its job waiting, the net finds nothing');
delete from ops.jobs where kind = 'core.support_access_lapse' and key = tests.id('access_b')::text;
select is(worker.reconcile_support_access_lapse(), 1, 'the net puts back the end the queue lost');
select is(worker.support_access_lapse(tests.id('access_b')), 'lapsed', 'an access past its end closes');
select is(
  (select ended_at = ends_at and ended_by is null from core.support_authorizations where id = tests.id('access_b')),
  true, 'at its own end, ended by no one'
);
select is(
  (select count(*)::int from ops.audit_events where action = 'support.access_lapsed' and actor_type = 'system'),
  1, 'and the trail says it ended by its time'
);
select is(worker.support_visit_lapse(tests.id('visit')), 'nothing', 'a visit the operator ended is left as it was');
select is(worker.reconcile_support_visit_lapse(), 1, 'the net finds the old visit still open');
select is(
  worker.support_visit_lapse((select id from ops.support_visits where reason = 'Uma visita antiga')),
  'lapsed', 'and its end closes it'
);

select * from finish();
