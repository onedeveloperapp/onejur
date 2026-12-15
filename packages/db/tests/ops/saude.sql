-- The worker's own look at the platform (worker.health_check; parity OP-052): each condition past its line counts an
-- alert, which the tick tells the operators once per condition and hour; under the line, nothing. The lines are
-- ref.settings. No personal data: lanes, kinds, processes and counts.
select plan(18);

select tests.two_firms();
select tests.operator();

-- A quiet platform counts nothing but the periodic kind the fixture leaves late.
select is(
  (select worker.health_check() - 'schedule_late'),
  '{}'::jsonb,
  'a quiet platform raises nothing else'
);
select ok(
  (select worker.health_check() -> 'schedule_late') ? 'tests.periodico',
  'a periodic kind three hours past its run is late'
);

-- Due work waiting past the line in a lane.
insert into ops.jobs (kind, lane, key, run_at) values ('tests.eco', 'core', 'a', now() - interval '20 minutes');
insert into ops.jobs (kind, lane, key, run_at) values ('tests.eco', 'core', 'b', now() - interval '5 minutes');
select ok((select worker.health_check() -> 'queue_deep') ? 'core', 'a lane with work due 20 minutes ago is deep');
select is(
  (select code from ops.alerts where kind = 'queue_deep' and key = 'core' order by id desc limit 1),
  '1',
  'counting only the work past the line'
);
update ref.settings set value = '30'::jsonb where key = 'health_queue_minutes';
select ok(not ((select worker.health_check()) ? 'queue_deep'), 'the line is the operator''s data');
update ref.settings set value = '15'::jsonb where key = 'health_queue_minutes';

-- A kind whose last three runs failed.
insert into ops.job_runs (job_id, kind, lane, key, attempt, outcome, error_code, finished_at)
select 0, 'tests.eco', 'core', '', n, 'retry', 'timeout', now() - make_interval(mins => n) from generate_series(1, 3) n;
select ok((select worker.health_check() -> 'job_failing') ? 'tests.eco', 'three failed runs in a row are failing');
insert into ops.job_runs (job_id, kind, lane, key, attempt, outcome, finished_at) values (0, 'tests.eco', 'core', '', 4, 'done', now());
select ok(
  not coalesce((select worker.health_check() -> 'job_failing') ? 'tests.eco', false),
  'a run that ends well after them is not'
);

-- Another process that beat this week and went silent.
insert into ops.worker_beats (process, at) values ('navegador', now() - interval '40 minutes');
insert into ops.worker_beats (process, at) values ('antigo', now() - interval '30 days');
select ok((select worker.health_check() -> 'process_silent') ? 'navegador', 'a process silent for 40 minutes is told');
select ok(
  not ((select worker.health_check() -> 'process_silent') ? 'antigo'),
  'one gone for a month is not a new silence'
);

-- The DJEN's registrations read too long ago.
insert into core.bar_registrations (user_id, uf, number) values (tests.id('person_a'), 'GO', '12345');
insert into lawsuits.djen_reads (registration_id, org_id, last_at)
select r.id, tests.id('firm_a'), now() - interval '30 hours' from core.bar_registrations r where r.user_id = tests.id('person_a');
select is((select (worker.health_check() ->> 'djen_late')::int), 1, 'a registration not read for 30 hours is late');

-- The AI spending far above a usual day, past the floor.
insert into ai.runs (org_id, task, version_id, lane, input_hash, cost_usd_micros, started_at)
select tests.id('firm_a'), v.task, v.id, 'ai-background', repeat('a', 64), 2000000, now() - make_interval(days => d)
from (select id, task from ai.prompt_versions limit 1) v, generate_series(1, 14) d;
select ok(not ((select worker.health_check()) ? 'ai_spend'), 'a day with no spend raises nothing');
insert into ai.runs (org_id, task, version_id, lane, input_hash, cost_usd_micros, started_at)
select tests.id('firm_a'), v.task, v.id, 'ai-background', repeat('b', 64), 9000000, now() from (select id, task from ai.prompt_versions limit 1) v;
select is((select (worker.health_check() ->> 'ai_spend')::numeric), 9.00, 'nine dollars against a usual two is told');

-- What it counted, the tick tells: one e-mail per condition.
select cmp_ok(private.alerts_raise(), '>=', 5, 'the alerts past their line become e-mails to the operators');

-- Only the worker runs it.
select tests.sign_in(tests.id('person_a'));
select throws_ok('select worker.health_check()', '42501', null, 'a person of a firm cannot run it');
select throws_ok('select admin.platform_health()', '42501', null, 'nor read the platform''s health');
select tests.sign_out();

-- The operator reads the health at the top of the console.
select tests.as_operator();
select is(
  (select p ->> 'late' from jsonb_array_elements(admin.platform_health() -> 'processes') p where p ->> 'process' = 'navegador'),
  'true',
  'the operator sees the silent process as late'
);
select ok(
  (select (h ->> 'waiting')::int >= 1 and (h ->> 'djen_late')::int = 1 and jsonb_array_length(h -> 'alerts') >= 5
   from (select admin.platform_health() as h) x),
  'with the work waiting, the late registration and the alerts of the day'
);
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok('select admin.platform_health()', '42501', null, 'never at aal1');
select tests.sign_out();

select * from finish();
