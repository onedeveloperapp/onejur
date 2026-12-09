-- The nets (rule 6; docs/PLANO.md 4.5: the queue is never the truth), with two firms: every kind by event or by
-- stored instant names its reconciler; each set query enqueues what is due and has no job, and nothing else; the hourly
-- run fans out one job per kind by event; the tick probes the instants; and what a net finds reaches the operator.
-- The time of a pgTAP file is one transaction, so now() does not move: an instant is brought to now instead.
select plan(27);

select tests.two_firms();
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description)
values ('tests_volta', true, 1000, array['application/pdf'], 24, 'Um propósito de teste que devolve arquivos.');
create table tests.uses (file_id uuid not null references docs.files (id) on delete restrict);
grant all on tests.uses to public;

-- ---------- The catalog ----------

select is_empty(
  $$ select kind from ops.job_kinds where kind !~ '^tests[.]' and enabled and (trigger = 'P') = (reconciler is not null) $$,
  'every kind by event or by instant names its net, and no periodic kind does'
);
select is_empty(
  $$ select kind from ops.job_kinds k where k.trigger = 'P' and k.enabled and not exists (select 1 from ops.schedules s where s.kind = k.kind) $$,
  'every periodic kind has its schedule'
);
select is((select cadence from ops.schedules where kind = 'ops.reconcile'), interval '1 hour', 'the nets of the kinds by event run once an hour');

-- ---------- The measure a person waits on ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('m1', (select file_id from api.file_reserve('upload', 'a.pdf', 'application/pdf', 10)));
select tests.keep('m2', (select file_id from api.file_reserve('upload', 'b.pdf', 'application/pdf', 10)));
select tests.keep('m3', (select file_id from api.file_reserve('upload', 'c.pdf', 'application/pdf', 10)));
select api.file_finish(tests.id('m1'));
select api.file_finish(tests.id('m3'));
select tests.sign_out();
select results_eq(
  $$ select id, finished_at is not null from docs.files where id in (tests.id('m1'), tests.id('m2')) order by name $$,
  $$ values (tests.id('m1'), true), (tests.id('m2'), false) $$,
  'a file keeps when the person said its bytes were sent'
);
-- The queue loses m1's measure; m3's dies and waits for the operator.
delete from ops.jobs where kind = 'docs.file_measure' and key = tests.id('m1')::text;
update ops.jobs set state = 'dead' where kind = 'docs.file_measure' and key = tests.id('m3')::text;
select is(worker.reconcile('docs.file_measure'), 1, 'the net enqueues the one measure the queue lost');
select results_eq(
  $$ select key, org_id from ops.jobs where kind = 'docs.file_measure' and state = 'queued' $$,
  $$ values (tests.id('m1')::text, tests.id('firm_a')) $$,
  'for the finished file with no job, in its firm; never the unfinished one, nor the one whose measure died'
);
select is(worker.reconcile('docs.file_measure'), 0, 'asked again, it finds nothing: the job exists');
select results_eq(
  $$ select count, code from ops.alerts where kind = 'work_reconciled' and key = 'docs.file_measure' $$,
  $$ values (1, '1') $$,
  'the operator hears that the queue lost work, and how much'
);

-- ---------- An e-mail whose job was lost ----------

select private.notice_reserve('ops.alert', null, 'email', 'alert', 'job_dead:a', 'operators', 'h1', '{"alert": "job_dead", "count": 2}');
select private.notice_reserve('ops.alert', null, 'email', 'alert', 'job_dead:b', 'operators', 'h1');
select private.notice_reserve('client.lembrete', tests.id('firm_a'), 'whatsapp', 'caso', '1', 'pessoa:9', 'h1');
select private.enqueue('ops.email_send',
  (select id::text from ops.outbound_notices where subject_id = 'job_dead:a'));
select private.notice_reserve('ops.alert', null, 'email', 'alert', 'job_dead:c', 'operators', 'h1');
update ops.outbound_notices set reserved_at = now() - interval '25 hours' where subject_id = 'job_dead:c';
select is(worker.reconcile('ops.email_send'), 1, 'the net enqueues the one e-mail notice with no job');
select results_eq(
  $$ select n.subject_id from ops.jobs j join ops.outbound_notices n on n.id::text = j.key where j.kind = 'ops.email_send' order by 1 $$,
  $$ values ('job_dead:a'), ('job_dead:b') $$,
  'never another channel, nor a notice past notice_reconcile_hours'
);
select is(
  (select params from ops.outbound_notices where subject_id = 'job_dead:a'),
  '{"alert": "job_dead", "count": 2}'::jsonb,
  'what the message is written from lives on the notice, so the send needs nothing the lost job carried'
);

-- ---------- Orphan bytes (CA-056) ----------

select tests.keep('o1', gen_random_uuid());
insert into storage.buckets (id, name) values ('tests-outro', 'tests-outro');
insert into storage.objects (bucket_id, name, created_at) values
  ('firm-files', 'org/' || tests.id('firm_a') || '/upload/' || tests.id('o1'), now() - interval '2 hours'),
  ('firm-files', (select path from docs.files where id = tests.id('m2')), now() - interval '2 hours'),
  ('firm-files', 'org/' || tests.id('firm_b') || '/upload/' || gen_random_uuid(), now() - interval '10 minutes'),
  ('firm-files', 'outra/coisa.pdf', now() - interval '2 hours'),
  ('tests-outro', 'org/' || tests.id('firm_a') || '/upload/' || gen_random_uuid(), now() - interval '2 hours');
select is(worker.reconcile('ops.storage_remove'), 1, 'the net finds the one orphan');
select results_eq(
  $$ select key, org_id, payload from ops.jobs where kind = 'ops.storage_remove' $$,
  $$ values ('firm-files:org/' || tests.id('firm_a') || '/upload/' || tests.id('o1'), null::uuid,
             jsonb_build_object('bucket', 'firm-files', 'path', 'org/' || tests.id('firm_a') || '/upload/' || tests.id('o1'))) $$,
  'an object of the firms'' bucket, in a file''s shape, older than an hour, that no row names; with no firm, which may be gone'
);
select is(worker.reconcile('ops.storage_remove'), 0, 'asked again, it finds nothing: the removal is queued');

-- ---------- The hourly run ----------

select results_eq(
  $$ select worker.reconcile('') $$,
  $$ select count(*)::int from ops.job_kinds where trigger = 'E' and enabled and reconciler is not null $$,
  'the hourly run enqueues one net per kind by event'
);
select results_eq(
  $$ select key from ops.jobs where kind = 'ops.reconcile' order by key $$,
  $$ select kind from ops.job_kinds where trigger = 'E' and enabled and reconciler is not null order by kind $$,
  'each keyed by its kind, so each runs, fails and is recorded on its own'
);
select is(worker.reconcile('nada.nada'), 0, 'a kind that does not exist finds nothing');

-- ---------- The stored instants, at every tick ----------

select tests.sign_in(tests.id('person_b'));
select tests.keep('r1', (select file_id from api.file_reserve('upload', 'r.pdf', 'application/pdf', 10)));
select tests.keep('t1', (select file_id from api.file_reserve('tests_volta', 't.pdf', 'application/pdf', 10)));
select tests.sign_out();
select tests.as_worker();
select worker.file_measured(tests.id('t1'), repeat('03', 32), 10, 'application/pdf', 1);
select tests.sign_out();
select is(
  (select take_back_at from docs.files where id = tests.id('t1')),
  (select created_at + interval '24 hours' from docs.files where id = tests.id('t1')),
  'a kept file of a purpose that takes files back stores the instant it is due'
);
select tests.as_worker();
select is(worker.file_take_back(tests.id('t1')), 'not_due', 'a take-back that runs early waits for its instant');
select tests.sign_out();
update docs.files set reserved_until = now() where id = tests.id('r1');
update docs.files set take_back_at = now() where id = tests.id('t1');
delete from ops.jobs where key in (tests.id('r1')::text, tests.id('t1')::text);
select tests.as_worker();
select is(worker.tick('t1', array['docs.expire_reservation']) ->> 'reconciled', '1', 'the tick probes the instants of the kinds its process knows');
select is(worker.tick('t1', array['docs.expire_reservation', 'docs.take_back_upload']) ->> 'reconciled', '1', 'each instant once: the first already has its job');
select tests.sign_out();
select results_eq(
  $$ select kind, key, org_id, run_at = now() from ops.jobs where key in (tests.id('r1')::text, tests.id('t1')::text) order by kind $$,
  $$ values ('docs.expire_reservation', tests.id('r1')::text, tests.id('firm_b'), true),
            ('docs.take_back_upload', tests.id('t1')::text, tests.id('firm_b'), true) $$,
  'both due now, in their firm'
);
insert into tests.uses (file_id) values (tests.id('t1'));
select tests.as_worker();
select is(worker.file_take_back(tests.id('t1')), 'in_use', 'a file something names stays');
select tests.sign_out();
select is((select take_back_at from docs.files where id = tests.id('t1')), null, 'and is no longer due, so no net brings it back');

-- ---------- What the operator receives, and who may run a net ----------

select ok(
  exists (
    select 1 from ops.outbound_notices n
    where n.kind = 'ops.alert' and n.subject_id = 'work_reconciled:docs.file_measure' and n.params ->> 'alert' = 'work_reconciled'
      and exists (select 1 from ops.jobs j where j.kind = 'ops.email_send' and j.key = n.id::text)
  ),
  'the tick turned the found work into one e-mail to the operators, written from the notice'
);
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select worker.reconcile('') $$, '42501', null, 'a person cannot run a net');
select tests.sign_out();
select tests.as_worker();
select throws_ok($$ select worker.reconcile_file_measure() $$, '42501', null, 'the worker runs a net only through worker.reconcile');
select tests.sign_out();

select * from finish();
