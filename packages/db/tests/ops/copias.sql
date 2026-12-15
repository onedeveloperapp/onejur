-- The copies outside the vendor and the monthly drill (docs/PLANO.md 4.8; parity OP-033, OP-034, OP-A12, PL-018,
-- PL-019), with two firms: the copies' console and its acts for the operator at aal2 alone; the runs and the drills as
-- the copies' process records them, a failure that will not be tried again alerted; the dumps past their nights; the
-- files of every firm to copy, and the copy of a file that left removed; each erasure a line for the log outside,
-- queued only where a copies' process exists, and done again in a restored copy; nothing of it read by a firm's person.
select plan(53);

select tests.two_firms();
select tests.operator();
create temp table kept (k text primary key, v jsonb);
grant select, insert on kept to public;

-- ---------- The schedules, off until a copies' process exists ----------

select is((select count(*)::int from ops.schedules where kind in ('ops.dump', 'ops.files_sync', 'ops.restore_drill') and not enabled),
  3, 'the copies'' schedules start off');
select is((select extract(hour from next_run at time zone 'America/Sao_Paulo')::int from ops.schedules where kind = 'ops.dump'),
  3, 'the dump at an hour of no use, 03:00 in Brasília');

-- ---------- Who reads and acts ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.backups() $$, '42501', null, 'a person of a firm reads no copy');
select throws_ok($$ select admin.backup_now() $$, '42501', null, 'nor asks for one');
select throws_ok($$ select count(*) from ops.backup_runs $$, '42501', null, 'nor reads the runs');
select throws_ok($$ select count(*) from ops.erasure_lines $$, '42501', null, 'nor the erasures'' lines');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.backups() $$, '42501', 'not_operator', 'the console asks for the second factor');
select throws_ok($$ select admin.backup_now() $$, '42501', 'not_operator', 'and so does a copy now');
select throws_ok($$ select admin.backup_link(1) $$, '42501', 'not_operator', 'and the link of a copy');
select tests.sign_out();

-- ---------- A copy now ----------

select tests.as_operator();
select is(admin.backup_now() ->> 'outcome', 'queued', 'the operator asks for a copy now');
select is(admin.backup_now() ->> 'outcome', 'waiting', 'a copy already waiting is not queued twice');
select is((admin.backup_now() ->> 'up')::boolean, false, 'and is told the copies'' process is not up');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'ops.dump' and state = 'queued'), 1, 'one dump in the queue');
select is((select (payload ->> 'asked_by')::uuid from ops.jobs where kind = 'ops.dump' and state = 'queued'),
  tests.id('operator'), 'with who asked for it');
select is((select count(*)::int from ops.audit_events where action = 'admin.backup_asked'), 3, 'each ask in the trail');

-- ---------- The runs, as the copies' process records them ----------

update ops.jobs set state = 'running', attempts = 1, locked_until = now() + interval '1 hour'
where kind = 'ops.dump' and state = 'queued';
insert into kept select 'job', to_jsonb((select id from ops.jobs where kind = 'ops.dump'));
select tests.as_worker();
insert into kept select 'run', to_jsonb(worker.backup_run_start('dump', (select v::text::bigint from kept where k = 'job')));
select worker.backup_run_end((select v::text::bigint from kept where k = 'run'), null,
  jsonb_build_object('bytes', 2048, 'sha256', repeat('ab', 32), 'place', 'copias', 'object_key',
    'despejos/20991231T060000000Z-1.dump.age', 'tables', 3, 'census', '{"cases.cases": 12}'::jsonb), false);
insert into kept select 'failed', to_jsonb(worker.backup_run_start('files', null));
select worker.backup_run_end((select v::text::bigint from kept where k = 'failed'), 'store_unavailable', null, true);
select tests.sign_out();
select results_eq(
  $$ select state, bytes, place, tables, asked_by from ops.backup_runs where id = (select v::text::bigint from kept where k = 'run') $$,
  $$ values ('done', 2048::bigint, 'copias', 3, tests.id('operator')) $$,
  'a dump done, with its size, place, tables and who asked'
);
select is((select state || ':' || error_code from ops.backup_runs where id = (select v::text::bigint from kept where k = 'failed')),
  'failed:store_unavailable', 'a failed copy keeps its code');
select is((select code from ops.alerts where kind = 'backup_failed' and key = 'ops.files_sync'), 'store_unavailable',
  'and alerts the operators when it will not be tried again');

-- ---------- The console and the link ----------

select tests.as_operator();
insert into kept select 'console', admin.backups();
select is((select jsonb_array_length(v -> 'dumps') from kept where k = 'console'), 1, 'the console lists the dumps');
select is((select v -> 'dumps' -> 0 ->> 'sha256' from kept where k = 'console'), repeat('ab', 32), 'with their hash');
select is((select v -> 'files' -> 0 ->> 'code' from kept where k = 'console'), 'store_unavailable',
  'and the copies of the files with their failure');
select is((select (v ->> 'keep_nights')::int from kept where k = 'console'), 30, 'and how many nights the bucket keeps');
select is(admin.backup_link((select v::text::bigint from kept where k = 'run')) ->> 'object_key',
  'despejos/20991231T060000000Z-1.dump.age', 'the link names the object of a kept dump');
select throws_ok(format('select admin.backup_link(%s)', (select v::text from kept where k = 'failed')), 'P0002',
  'backup_not_found', 'never a copy that failed');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'admin.backup_downloaded'), 1, 'the link in the trail');

-- ---------- The nights kept ----------

insert into ops.backup_runs (kind, state, started_at, finished_at, bytes, sha256, place, object_key)
values ('dump', 'done', now() - interval '31 days', now() - interval '31 days', 10, repeat('cd', 32), 'copias',
        'despejos/20990101T060000000Z-9.dump.age');
insert into kept select 'old', to_jsonb((select id from ops.backup_runs where object_key like '%-9.dump.age'));
select tests.as_worker();
select is((worker.backup_keep() -> 'expired' -> 0 ->> 'object_key'), 'despejos/20990101T060000000Z-9.dump.age',
  'a dump past its nights is told to leave the bucket');
select ok(worker.backup_keep() ->> 'oldest_kept' is not null, 'with the oldest dump still kept');
select is(worker.backups_removed(array[(select v::text::bigint from kept where k = 'old')]), 1,
  'and is said removed once it left');
select tests.sign_out();

-- ---------- The files of every firm ----------

insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
select gen_random_uuid(), f, 'firm-files', 'org/' || f || '/reading/' || gen_random_uuid(), 'reading', 'documento',
  'application/pdf', 100, repeat('a', 64), 'stored', now(), now()
from unnest(array[tests.id('firm_a'), tests.id('firm_b')]) f;
select is((select count(*)::int from worker.files_to_sync(null, 100) s join docs.files f on f.id = s.file_id
           where f.org_id in (tests.id('firm_a'), tests.id('firm_b'))), 2, 'the kept files of both firms are to copy');
select worker.file_synced(s.file_id, s.bucket, s.path, 'arquivos/' || s.bucket || '/' || s.path || '.age', 120, null)
from worker.files_to_sync(null, 100) s join docs.files f on f.id = s.file_id
where f.org_id in (tests.id('firm_a'), tests.id('firm_b'));
select is((select count(*)::int from worker.files_to_sync(null, 100) s join docs.files f on f.id = s.file_id
           where f.org_id in (tests.id('firm_a'), tests.id('firm_b'))), 0, 'once copied, they are not asked again');
delete from docs.files where org_id = tests.id('firm_a') and purpose = 'reading' and bytes = 100;
select is((select count(*)::int from worker.files_to_unsync(100) u join ops.file_sync s using (file_id)
           where s.path like 'org/' || tests.id('firm_a') || '/%'), 1, 'the copy of a file that left firm A is to remove');
select is((select count(*)::int from worker.files_to_unsync(100) u join ops.file_sync s using (file_id)
           where s.path like 'org/' || tests.id('firm_b') || '/%'), 0, 'and nothing of firm B');
select worker.file_unsynced(u.file_id) from worker.files_to_unsync(100) u;
select is((select count(*)::int from worker.files_to_unsync(100)), 0, 'once removed, it is not asked again');

-- ---------- The erasures ----------

insert into core.people (org_id, full_name, cpf, email, phone)
values (tests.id('firm_a'), 'Pessoa Apagada Teste', '11144477735', 'apagada@exemplo.test', '62999990009');
select tests.keep('erased', (select id from core.people where cpf = '11144477735' and org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select ok((api.person_erase(tests.id('erased')) ->> 'cases') = '0', 'who manages firm A erases a person''s data');
select tests.sign_out();
select results_eq(
  $$ select kind, firm, subject, logged_at from ops.erasure_lines where subject = tests.id('erased') $$,
  $$ values ('person', tests.id('firm_a'), tests.id('erased'), null::timestamptz) $$,
  'the erasure leaves a line of ids and instant for the log outside'
);
select is((select count(*)::int from ops.jobs j join ops.erasure_lines l on j.key = l.id::text
           where j.kind = 'ops.erasure_log' and l.subject = tests.id('erased')), 0,
  'with no copies'' process in the environment, the line waits without a job');
insert into ops.worker_beats (process, at) values ('copias', now()) on conflict (process) do update set at = now();
insert into kept select 'line', to_jsonb((select id from ops.erasure_lines where subject = tests.id('erased')));
select tests.as_worker();
select ok((worker.copias_started() ->> 'schedules')::int = 4, 'the copies'' process turns its schedules on, the metrics'' reading included');
select tests.sign_out();
select is((select count(*)::int from ops.jobs j join ops.erasure_lines l on j.key = l.id::text
           where j.kind = 'ops.erasure_log' and l.subject = tests.id('erased')), 1, 'and queues the line that waited');
select tests.as_worker();
select is(worker.erasure_line((select v::text::bigint from kept where k = 'line')) ->> 'kind', 'person',
  'the line says what was erased, and nothing of the person');
select worker.erasure_logged((select v::text::bigint from kept where k = 'line'), 'apagamentos/x.json');
select tests.sign_out();
select is(worker.reconcile_erasure_log(), 0, 'a line outside needs no job again');

-- ---------- An erasure done again in a restored copy ----------

update core.people
set email = 'apagada@exemplo.test', phone = '62999990009', erased_at = null, erased_by = null
where id = tests.id('erased');
select is(private.erasure_replay('person', tests.id('firm_a'), tests.id('erased')), 'replayed',
  'a copy older than the erasure erases the person again');
select results_eq($$ select email, phone, erased_at is not null from core.people where id = tests.id('erased') $$,
  $$ values (null::text, null::text, true) $$, 'the name and the CPF stay, the rest goes again');
select is(private.erasure_replay('person', tests.id('firm_a'), tests.id('erased')), 'already', 'twice changes nothing');
select is(private.erasure_replay('person', tests.id('firm_b'), tests.id('erased')), 'absent',
  'the line of firm A never touches firm B');
select tests.keep('gone', tests.person('conta.apagada'));
select is(private.erasure_replay('account', null, tests.id('gone')), 'replayed', 'a deleted account is deleted again');
select is((select count(*)::int from core.firms where id = tests.id('firm_b')), 1, 'firm B stays');

-- ---------- The drill ----------

update ops.backup_runs set removed_at = now() where kind = 'dump';
select tests.as_worker();
select is(worker.drill_start(null) -> 'dump', 'null'::jsonb, 'with no dump kept, the drill has nothing to restore');
select tests.sign_out();
select is((select report_code from ops.restore_drills order by id desc limit 1), 'no_dump', 'and fails at once with why');
update ops.backup_runs set removed_at = null where id = (select v::text::bigint from kept where k = 'run');
select tests.as_worker();
insert into kept select 'drill', worker.drill_start(null);
select is((select v -> 'dump' ->> 'object_key' from kept where k = 'drill'), 'despejos/20991231T060000000Z-1.dump.age',
  'the drill restores the latest dump kept');
select worker.drill_end((select (v ->> 'drill')::bigint from kept where k = 'drill'), 'isolation_failed',
  jsonb_build_object('storage', 'memory', 'tables_restored', 3, 'erasures_replayed', 1,
    'isolation', jsonb_build_object('ok', false, 'leaks', jsonb_build_array('cases.cases'))));
select tests.sign_out();
select results_eq(
  $$ select state, storage, tables_restored, erasures_replayed from ops.restore_drills
     where id = (select (v ->> 'drill')::bigint from kept where k = 'drill') $$,
  $$ values ('failed', 'memory', 3, 1) $$,
  'a drill that did not pass keeps what it measured'
);
select is((select sum(count)::int from ops.alerts where kind = 'drill_failed'), 2,
  'and each drill that did not pass alerts the operators');

-- ---------- What is kept ----------

update ops.erasure_lines set logged_at = now() - interval '90 days', object_key = 'apagamentos/y.json'
where subject = tests.id('erased');
select tests.as_worker();
select ok(worker.retention('registro_de_apagamentos') >= 1, 'the lines outside past their term leave');
select tests.sign_out();
select is((select count(*)::int from ops.erasure_lines where subject = tests.id('erased')), 0, 'and the line is gone');

select * from finish();
