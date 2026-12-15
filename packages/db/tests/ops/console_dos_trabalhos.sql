-- The queue in the operator's console (parity OP-053) and the retention (OP-042, OP-A19), with two firms: what died, is
-- late or waits is read by the operator alone and with nothing of what a job carries; the acts on the dead ones, with
-- the trail; a dead row that leaves when its subject is done; and each class erasing only what is past its term.
select plan(32);

select tests.two_firms();
select tests.operator();
create temp table kept (k text primary key, v jsonb);
grant select, insert on kept to public;

-- ---------- The queue ----------

insert into ops.jobs (kind, lane, org_id, key, payload, state, attempts, last_error_code) values
  ('tests.eco', 'core', tests.id('firm_a'), 'segredo:1', '{"segredo": 1}', 'dead', 3, 'vendor_down'),
  ('tests.eco', 'core', tests.id('firm_b'), 'segredo:2', '{}', 'dead', 3, 'vendor_down'),
  ('tests.eco', 'core', tests.id('firm_b'), 'segredo:3', '{}', 'dead', 3, 'bad_answer'),
  ('tests.eco', 'core', tests.id('firm_b'), 'segredo:4', '{}', 'dead', 3, null);
insert into ops.jobs (kind, lane, org_id, key, run_at) values
  ('tests.eco', 'core', tests.id('firm_a'), 'tarde', now() - interval '20 minutes'),
  ('tests.eco', 'core', tests.id('firm_a'), 'segredo:2', now());
insert into ops.jobs (kind, lane, key, run_at, attempts, last_error_code) values
  ('tests.eco', 'core', 'de novo', now() + interval '1 hour', 1, 'vendor_timeout');
insert into ops.job_runs (job_id, kind, lane, org_id, key, attempt, outcome, started_at) values
  (1, 'tests.periodico', 'maintenance', null, '', 1, 'done', now() - interval '2 seconds'),
  (2, 'tests.eco', 'core', tests.id('firm_a'), 'segredo:9', 1, 'done', now());
insert into ops.job_runs (job_id, kind, lane, org_id, key, attempt, outcome, error_code, started_at) values
  (3, 'tests.eco', 'core', tests.id('firm_a'), 'segredo:9', 1, 'retry', 'vendor_down', now());
select private.alert_count('work_reconciled', 'tests.eco', '2');

select tests.as_operator('aal1');
select throws_ok($$ select admin.jobs_console() $$, '42501', 'not_operator', 'the console asks for the second factor');
select throws_ok($$ select * from admin.retention() $$, '42501', 'not_operator', 'and so does the retention');
select throws_ok($$ select admin.retry_dead_jobs('tests.eco', 'vendor_down') $$, '42501', 'not_operator', 'and the acts');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.jobs_console() $$, '42501', null, 'a person of a firm reads no queue');
select throws_ok($$ select worker.retention('sino') $$, '42501', null, 'and erases nothing');
select tests.sign_out();

select tests.as_operator();
insert into kept select 'before', admin.jobs_console();
select tests.sign_out();
select results_eq(
  $$ select d ->> 'code', (d ->> 'count')::int, jsonb_array_length(d -> 'firms')
     from kept, jsonb_array_elements(v -> 'dead') d where k = 'before' order by 1 $$,
  $$ values ('', 1, 1), ('bad_answer', 1, 1), ('vendor_down', 2, 2) $$,
  'what died is told by kind and error, with how many and whose'
);
select results_eq(
  $$ select l ->> 'state', (l ->> 'count')::int, (l ->> 'stopped')::boolean
     from kept, jsonb_array_elements(v -> 'late') l where k = 'before' and l ->> 'kind' = 'tests.eco' $$,
  $$ values ('queued', 1, false) $$,
  'what is due for five minutes is late'
);
select is(
  (select r ->> 'code' from kept, jsonb_array_elements(v -> 'retrying') r where k = 'before' and r ->> 'kind' = 'tests.eco'),
  'vendor_timeout', 'what waits to try again is told with its error'
);
select results_eq(
  $$ select s ->> 'outcome', (s ->> 'every')::int from kept, jsonb_array_elements(v -> 'schedules') s
     where k = 'before' and s ->> 'kind' = 'tests.periodico' $$,
  $$ values ('done', 3600) $$,
  'a schedule says how its last run ended'
);
select is(
  (select (n ->> 'times')::int from kept, jsonb_array_elements(v -> 'nets') n where k = 'before' and n ->> 'kind' = 'tests.eco'),
  1, 'and what a net corrected'
);
select results_eq(
  $$ select d ->> 'kind', (d ->> 'done')::int, (d ->> 'failed')::int
     from kept, jsonb_array_elements(v -> 'day') d where k = 'before' and d ->> 'kind' like 'tests.%' order by 1 $$,
  $$ values ('tests.eco', 1, 1), ('tests.periodico', 1, 0) $$,
  'what ran in a day is counted by kind'
);
select results_eq(
  $$ select f ->> 'code', f ->> 'outcome' from kept, jsonb_array_elements(v -> 'failures') f where k = 'before' $$,
  $$ values ('vendor_down', 'retry') $$,
  'and each failure of the week is told'
);
select ok((select v::text not like '%segredo%' from kept where k = 'before'), 'nothing of what a job carries is read');

-- ---------- The acts on what died ----------

select tests.as_operator();
select is(admin.retry_dead_jobs('tests.eco', 'vendor_down'), 2, 'the operator tries again all of one error');
select throws_ok($$ select admin.retry_dead_jobs('tests.eco', 'vendor_down') $$, 'P0002', 'jobs_none', 'once');
select throws_ok($$ select admin.discard_dead_jobs('tests.eco', 'bad_answer', ' ') $$, '22023', 'reason_invalid', 'discarding asks why');
select is(admin.discard_dead_jobs('tests.eco', 'bad_answer', 'O pedido já foi refeito à mão'), 1, 'and takes away only that error');
select tests.sign_out();
select results_eq(
  $$ select key, state, attempts from ops.jobs where key in ('segredo:1', 'segredo:2', 'segredo:3', 'segredo:4') order by 1, 2 $$,
  $$ values ('segredo:1', 'queued', 0), ('segredo:2', 'queued', 0), ('segredo:4', 'dead', 3) $$,
  'the retried ones wait, one row a subject; the discarded one is gone; another error stays'
);
select results_eq(
  $$ select action, actor_type, (metadata ->> 'count')::int, metadata ->> 'reason' from ops.audit_events
     where entity_type = 'job_kind' order by 1 $$,
  $$ values ('admin.jobs_discarded', 'operator', 1, 'O pedido já foi refeito à mão'),
            ('admin.jobs_retried', 'operator', 2, null) $$,
  'both in the trail'
);
insert into ops.jobs (kind, lane, key, state, locked_by, locked_until, attempts) values
  ('tests.eco', 'core', 'segredo:4', 'running', 'w1', now() + interval '1 minute', 1);
select ok(worker.finish((select id from ops.jobs where key = 'segredo:4' and state = 'running'), 'w1'), 'a later run of the subject is done');
select is((select count(*)::int from ops.jobs where key = 'segredo:4'), 0, 'and its dead row leaves with it');

-- ---------- The retention ----------

select is_empty(
  $$ select class from ops.retention_policies where eraser is not null and keep is null $$,
  'every class with an eraser has a term'
);
select is_empty(
  $$ select p.table_name from ref.partitions p
     where not exists (select 1 from ops.retention_policies c where c.class = p.retention_class and c.applied_by = 'ops.partitions') $$,
  'every partitioned table is of a class'
);

select is_empty(
  $$ select c.class from ops.retention_policies c left join ops.job_kinds k on k.kind = c.applied_by where k.kind is null $$,
  'every class names the job that applies it'
);

insert into msg.notifications (org_id, user_id, kind, message_key, source_key, created_at) values
  (tests.id('firm_a'), tests.id('person_a'), 'tests.aviso', 'x', 'velho', now() - interval '13 months'),
  (tests.id('firm_b'), tests.id('person_b'), 'tests.aviso', 'x', 'velho', now() - interval '13 months'),
  (tests.id('firm_a'), tests.id('person_a'), 'tests.aviso', 'x', 'novo', now() - interval '11 months'),
  (tests.id('firm_b'), tests.id('person_b'), 'tests.aviso', 'x', 'novo', now());
insert into core.invitations (org_id, kind, email, firm_function, created_at, expires_at, accepted_at) values
  (tests.id('firm_a'), 'join', 'velha@exemplo.test', 'advogado', now() - interval '300 days', now() - interval '290 days', null),
  (tests.id('firm_b'), 'join', 'aceita@exemplo.test', 'advogado', now() - interval '300 days', now() - interval '290 days', now() - interval '295 days'),
  (tests.id('firm_b'), 'join', 'aberta@exemplo.test', 'advogado', now(), now() + interval '7 days', null);
insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, state, reserved_at) values
  (tests.id('firm_a'), 'tests.aviso', 'email', 'x', '1', 'a', 'sent', now() - interval '13 months'),
  (tests.id('firm_b'), 'tests.aviso', 'email', 'x', '2', 'b', 'reserved', now() - interval '13 months'),
  (tests.id('firm_b'), 'tests.aviso', 'email', 'x', '3', 'b', 'sent', now());

select tests.as_worker();
select is(worker.retention('sino'), 2, 'the bell''s old notices leave, of both firms');
select is(worker.retention('sino'), 0, 'and a second run takes nothing');
select is(worker.retention('convites'), 2, 'the ended invitations leave, accepted or not');
select is(worker.retention('envios'), 1, 'a notice sent long ago leaves; one that still waits stays');
select is(worker.retention('auditoria'), 0, 'the trail has no term yet');
select tests.sign_out();
select results_eq(
  $$ select source_key from msg.notifications where kind = 'tests.aviso' order by created_at $$,
  $$ values ('novo'), ('novo') $$,
  'what is inside its term stays'
);
select is(
  (select count(*)::int from ops.jobs where kind = 'ops.retention'),
  0, 'the sweeps of a class ask for no other'
);
-- Each phase adds its classes (the books' livros with F10): the run asks for as many jobs as there are.
select set_config('tests.classes', (select count(*)::text from ops.retention_policies
                                     where eraser is not null and keep is not null), true);
select tests.as_worker();
select is(worker.retention(''), current_setting('tests.classes')::int,
  'the schedule''s run asks for one job per class with a term');
select tests.sign_out();

select * from finish();
