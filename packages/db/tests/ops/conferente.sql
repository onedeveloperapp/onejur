-- The hourly check of what waits for a person (docs/PLANO.md 4.2), with two firms: every kind of attention names a
-- predicate of the right shape; the check opens what is missing, closes what no longer waits and corrects what
-- changed, for every firm in one statement, keeping when each wait began; the hourly run fans out one job per kind;
-- and a correction reaches the operator.
select plan(14);

select tests.two_firms();

-- A domain of the tests: things pending, and the predicate that says which should wait for a person.
create table tests.pendencias (org_id uuid not null, id text not null, prazo timestamptz, para uuid);
create function tests.attention_pendencias() returns setof ops.attention_due
language sql stable as $$
  select p.org_id, 'pendencia', p.id, null::uuid, p.para, null::timestamptz, p.prazo, null::timestamptz,
         jsonb_build_object('n', length(p.id)), null::core.firm_function[]
  from tests.pendencias p
$$;
insert into ref.attention_kinds (kind, grp, icon, message_key, predicate)
values ('tests.pendencia', 'teste', 'bell', 'teste.pendencia', 'tests.attention_pendencias()'::regprocedure);

-- ---------- The catalog ----------

select is_empty(
  $$ select kind from ref.attention_kinds where kind !~ '^tests[.]' and predicate is null $$,
  'every kind of attention names its predicate'
);
select is_empty(
  $$ select k.kind from ref.attention_kinds k join pg_proc p on p.oid = k.predicate::oid
     where not p.proretset or p.prorettype <> 'ops.attention_due'::regtype or p.pronargs <> 0 $$,
  'every predicate answers a set of ops.attention_due, with no arguments'
);
select is((select cadence from ops.schedules where kind = 'ops.attention_reconcile'), interval '1 hour', 'the check runs once an hour');

-- ---------- The check ----------

-- What the commands left: a wait that ended without its row closed (a2), one whose deadline moved (a1, since kept),
-- and in the other firm one never opened (b1) and one opened without its numbers (a1 of firm B, a different subject
-- from a1 of firm A).
insert into tests.pendencias (org_id, id, prazo, para) values
  (tests.id('firm_a'), 'a1', now() + interval '2 days', tests.id('person_a')),
  (tests.id('firm_b'), 'b1', now() + interval '1 day', null),
  (tests.id('firm_b'), 'a1', null, null);
select private.attention_open('tests.pendencia', tests.id('firm_a'), 'pendencia', 'a1', null, tests.id('person_a'),
  now() + interval '1 day', null, now() - interval '3 days', '{"n": 2}');
update ops.attention set since = now() - interval '3 days' where subject_id = 'a1';
select private.attention_open('tests.pendencia', tests.id('firm_a'), 'pendencia', 'a2');
select private.attention_open('tests.pendencia', tests.id('firm_b'), 'pendencia', 'a1');
delete from ops.mark_log where topic = 'atencao';

select is(worker.attention_reconcile('tests.pendencia'), 4, 'the check corrects four rows: one opened, one closed, two corrected');
select results_eq(
  $$ select org_id, subject_id, for_user, due_at, detail from ops.attention where kind = 'tests.pendencia' order by org_id = tests.id('firm_a') desc, subject_id $$,
  $$ values (tests.id('firm_a'), 'a1', tests.id('person_a'), now() + interval '2 days', '{"n": 2}'::jsonb),
            (tests.id('firm_b'), 'a1', null::uuid, null::timestamptz, '{"n": 2}'::jsonb),
            (tests.id('firm_b'), 'b1', null::uuid, now() + interval '1 day', '{"n": 2}'::jsonb) $$,
  'each firm keeps exactly what its rows say waits, with the values they say'
);
select is(
  (select since from ops.attention where kind = 'tests.pendencia' and org_id = tests.id('firm_a') and subject_id = 'a1'),
  now() - interval '3 days',
  'a correction is not a new wait: since is kept'
);
select is(
  (select shows_from from ops.attention where kind = 'tests.pendencia' and org_id = tests.id('firm_a') and subject_id = 'a1'),
  now() - interval '3 days',
  'nor is when it shows, which the predicate did not say'
);
select is(
  (select for_functions is null and module_key is null from ops.attention where kind = 'tests.pendencia' and subject_id = 'b1'),
  true,
  'a row it opens takes who sees it from the catalog'
);
select is(worker.attention_reconcile('tests.pendencia'), 0, 'asked again, everything already agrees');
select results_eq(
  $$ select count, code from ops.alerts where kind = 'attention_reconciled' and key = 'tests.pendencia' $$,
  $$ values (1, 'abertas 1, fechadas 1, corrigidas 2') $$,
  'the operator hears that a command missed its rows, and how'
);

-- The check corrects the screens too: the firms' marks moved.
select is(
  (select count(distinct org_id)::int from ops.mark_log where topic = 'atencao'),
  2,
  'both firms'' attention marks moved, so their screens read again'
);

-- ---------- The hourly run, and who may run it ----------

select results_eq(
  $$ select worker.attention_reconcile('') $$,
  $$ select count(*)::int from ref.attention_kinds where predicate is not null $$,
  'the hourly run enqueues one check per kind that names a predicate'
);
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select worker.attention_reconcile('tests.pendencia') $$, '42501', null, 'a person cannot run the check');
select tests.sign_out();
select tests.as_worker();
select lives_ok($$ select worker.attention_reconcile('nada.nada') $$, 'the worker runs it; a kind that does not exist finds nothing');
select tests.sign_out();

select * from finish();
