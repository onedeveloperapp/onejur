-- The append-only tables partitioned by month (docs/PLANO.md 4.2): every partitioned table is declared, has its
-- current month and the next ones (UTC), keeps its rules (the trail refuses a change, a person reads only their firm's
-- rows), and the daily kind makes the months ahead and drops whole the ones past their keep, once.
select plan(13);

select tests.two_firms();

-- ---------- The catalog ----------

select set_eq(
  $$ select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'p' and not c.relispartition and n.nspname not in ('tests', 'storage', 'auth', 'realtime') $$,
  $$ select table_name from ref.partitions $$,
  'every partitioned table is declared in ref.partitions, and every declared one is partitioned'
);
select is_empty(
  $$ select p.table_name || ' ' || to_char(m, 'YYYY-MM')
     from ref.partitions p,
          generate_series(date_trunc('month', now() at time zone 'UTC'),
                          date_trunc('month', now() at time zone 'UTC') + make_interval(months => p.months_ahead),
                          interval '1 month') m
     where to_regclass(p.table_name || '_' || to_char(m, 'YYYY_MM')) is null $$,
  'each has its current month and the months ahead'
);
select is(
  (select pg_get_expr(c.relpartbound, c.oid) from pg_class c
   where c.oid = to_regclass('ops.audit_events_' || to_char(now() at time zone 'UTC', 'YYYY_MM'))),
  format('FOR VALUES FROM (%L) TO (%L)',
    date_trunc('month', now() at time zone 'UTC') at time zone 'UTC',
    (date_trunc('month', now() at time zone 'UTC') + interval '1 month') at time zone 'UTC'),
  'a month is a UTC month'
);

-- ---------- The trail keeps its rules ----------

select tests.sign_in(tests.id('person_a'));
select private.record_audit('tests.probe', tests.id('firm_a'), 'caso', 'p1');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select private.record_audit('tests.probe', tests.id('firm_b'), 'caso', 'p1');
select is((select count(*)::int from ops.audit_events where entity_id = 'p1'), 1, 'a person reads only their firm''s trail, through the partitions');
select tests.sign_out();
select is(
  (select tableoid::regclass::text from ops.audit_events where entity_id = 'p1' and org_id = tests.id('firm_a')),
  'ops.audit_events_' || to_char(now() at time zone 'UTC', 'YYYY_MM'),
  'an event lands in its month'
);
select throws_ok($$ update ops.audit_events set action = 'tests.probe' where entity_id = 'p1' $$, '42501', 'audit_append_only', 'the trail refuses a change');
select throws_ok($$ delete from ops.audit_events where entity_id = 'p1' $$, '42501', 'audit_append_only', 'and a delete outside an erasure');
select throws_ok(
  format('delete from %s where entity_id = %L', 'ops.audit_events_' || to_char(now() at time zone 'UTC', 'YYYY_MM'), 'p1'),
  '42501', 'audit_append_only', 'also on the month itself'
);

-- ---------- The daily kind ----------

create table tests.registro (at timestamptz not null) partition by range (at);
create table tests.registro_velho partition of tests.registro
  for values from ('2000-01-01 00:00+00') to ('2000-02-01 00:00+00');
insert into ops.retention_policies (class, domain, name, keep, action, basis, applied_by)
values ('tests_registro', 'testes', 'Uma classe de teste', interval '30 days', 'drop_month', 'Um teste.', 'ops.partitions');
insert into ref.partitions (table_name, months_ahead, retention_class, description)
values ('tests.registro', 2, 'tests_registro', 'Uma tabela de teste.');
select tests.as_worker();
select is(worker.partitions(), '{"created": 3, "dropped": 1}'::jsonb, 'it makes the current month and two ahead, and drops the month past its keep');
select is(worker.partitions(), '{"created": 0, "dropped": 0}'::jsonb, 'run again, it changes nothing');
select tests.sign_out();
select is(to_regclass('tests.registro_velho'), null, 'the old month left whole');
select lives_ok($$ insert into tests.registro values (now()) $$, 'and a row of now has its month');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select worker.partitions() $$, '42501', null, 'a person cannot make or drop months');
select tests.sign_out();

select * from finish();
