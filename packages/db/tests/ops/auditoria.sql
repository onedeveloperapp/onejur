-- The trail (rule 8; docs/PLANO.md 4.2; parity OP-020, OP-A15) and the configuration as data (rule 4), with two firms.
select plan(19);

select tests.two_firms();
select tests.keep('colleague_a', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('colleague_a'));

-- A person of firm A records an act of firm A: the kind of actor and the actor come from the session.
select tests.sign_in(tests.id('person_a'));
select ok(private.record_audit('tests.probe', tests.id('firm_a'), 'teste', '1') > 0, 'A records an event of firm A');
select throws_ok(
  $$ select private.record_audit('tests.probe', tests.id('firm_b'), 'teste', '2') $$,
  '42501', 'audit_other_firm', 'A cannot record an event of firm B'
);
select throws_ok(
  $$ select private.record_audit('tests.not_listed', tests.id('firm_a')) $$,
  '22023', 'audit_action_unknown', 'an action that is not listed is refused'
);
select throws_ok(
  $$ select private.record_audit('tests.system_only', tests.id('firm_a')) $$,
  '42501', 'audit_actor_not_allowed', 'a person cannot record an action only the system may'
);
select throws_ok(
  $$ insert into ops.audit_events (org_id, actor_type, action) values (tests.id('firm_a'), 'system', 'tests.probe') $$,
  '42501', null, 'a session never inserts into the trail directly'
);
select results_eq(
  $$ select actor_type, actor_id, org_id from ops.audit_events where action = 'tests.probe' $$,
  $$ values ('person', tests.id('person_a'), tests.id('firm_a')) $$,
  'the owner of A reads the event, written as person, with A as the actor'
);

-- A colleague who is a member reads no trail; the owner of B reads none of A's.
select tests.sign_out();
select tests.sign_in(tests.id('colleague_a'));
select is((select count(*)::int from ops.audit_events), 0, 'a member of A reads no trail');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from ops.audit_events), 0, 'the owner of B reads nothing of A');

-- The worker records as system, and as ai when it says so for the transaction.
select tests.as_worker();
select ok(private.record_audit('tests.system_only', tests.id('firm_b'), 'teste', '3') > 0, 'the worker records an action only the system may');
select set_config('app.actor', 'ai', true);
select ok(private.record_audit('tests.system_only', tests.id('firm_b'), 'teste', '4') > 0, 'the worker records it as the AI');
select set_config('app.actor', '', true);
select tests.sign_out();
select results_eq(
  $$ select actor_type, actor_id is null from ops.audit_events where action = 'tests.system_only' order by id $$,
  $$ values ('system', true), ('ai', true) $$,
  'the kinds are system and ai, with no person'
);

-- The trail only grows, even for the owner of the tables; an erasure is the one way out.
select throws_ok($$ update ops.audit_events set entity_id = 'x' $$, '42501', 'audit_append_only', 'no event is ever changed');
select throws_ok($$ delete from ops.audit_events $$, '42501', 'audit_append_only', 'no event is deleted outside an erasure');
select set_config('app.erasure', 'on', true);
select lives_ok($$ delete from ops.audit_events where action = 'tests.system_only' $$, 'an erasure may delete');
select set_config('app.erasure', '', true);

-- Who acted and then left stays in the trail (D10): their account goes, the event and its id stay.
select tests.sign_in(tests.id('colleague_a'));
select private.record_audit('tests.probe', tests.id('firm_a'), 'teste', '5');
select tests.sign_out();
select lives_ok(
  format('delete from auth.users where id = %L', tests.id('colleague_a')),
  'the account of a person who acted can be deleted'
);
select is(
  (select actor_id from ops.audit_events where entity_id = '5'),
  tests.id('colleague_a'),
  'their event stays, with the id that now names nobody'
);

-- The configuration: one value per statement, readable by a signed-in person, never written by one.
insert into ref.settings (key, value) values ('visita', '{"minutos": 30}');
select tests.sign_in(tests.id('person_a'));
select is(((select private.knobs()) -> 'visita' ->> 'minutos')::int, 30, 'knobs() gives the configuration in one value');
select throws_ok(
  $$ update ref.settings set value = '{"minutos": 600}' where key = 'visita' $$,
  '42501', null, 'a person does not change the configuration'
);
select is(
  (select count(*)::int from ops.audit_events where org_id = tests.id('firm_a')),
  2,
  'the owner of A still reads the two events of A'
);

select * from finish();
