-- One queue (rule 6; docs/PLANO.md 4.5): enqueue, reserve, finish, fail, retry, die, the tick and the beat, with two
-- firms. The time of a pgTAP file is one transaction, so now() does not move: what is due is run_at <= now().
select plan(28);

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));

-- Enqueue: a person enqueues for their own firm only, and a second enqueue of a subject waits as one row.
select ok(private.enqueue('tests.eco', 'caso:1', tests.id('firm_a')) > 0, 'a person enqueues for their own firm');
select is(
  private.enqueue('tests.eco', 'caso:1', tests.id('firm_a')),
  private.enqueue('tests.eco', 'caso:1', tests.id('firm_a')),
  'a second enqueue of the same subject is the same waiting row'
);
select throws_ok($$ select private.enqueue('tests.eco', 'caso:2', tests.id('firm_b')) $$, '42501', 'job_other_firm', 'not for another firm');
select throws_ok($$ select private.enqueue('tests.nada', 'x', tests.id('firm_a')) $$, '22023', 'job_kind_unknown', 'not an unknown kind');
select throws_ok($$ select * from worker.claim('w', array['tests.eco']) $$, '42501', null, 'a person cannot reserve work');
select tests.sign_out();

-- A later enqueue never pushes the time back; an earlier one brings it forward.
select private.enqueue('tests.eco', 'caso:3', tests.id('firm_b'), '{}', now() + interval '1 hour');
select private.enqueue('tests.eco', 'caso:3', tests.id('firm_b'), '{}', now() + interval '2 hours');
select is((select run_at from ops.jobs where key = 'caso:3'), now() + interval '1 hour', 'a later enqueue keeps the earlier time');
select private.enqueue('tests.eco', 'caso:3', tests.id('firm_b'));
select is((select run_at from ops.jobs where key = 'caso:3'), now(), 'an earlier enqueue brings it forward');

-- The worker's role may reserve; the rest runs as the test's own role, which can read the queue to check it.
select tests.as_worker();
select lives_ok($q$ select * from worker.claim('w9', array['tests.nenhum']) $q$, 'the worker role may reserve');
select tests.sign_out();

-- The worker reserves what is due, of the kinds it knows.
select results_eq(
  $$ select key, attempts from worker.claim('w1', array['tests.eco']) order by key $$,
  $$ values ('caso:1', 1), ('caso:3', 1) $$,
  'the worker reserves the due jobs of its kinds'
);
select is_empty($$ select * from worker.claim('w1', array['tests.outro']) $$, 'a kind the build does not know waits');
select is((select count(*)::int from ops.jobs where state = 'running'), 2, 'both are running');

-- An enqueue while the subject runs makes one new waiting row, never a second run.
select private.enqueue('tests.eco', 'caso:1', tests.id('firm_a'));
select private.enqueue('tests.eco', 'caso:1', tests.id('firm_a'));
select is((select count(*)::int from ops.jobs where key = 'caso:1'), 2, 'one running and one waiting for the subject');
select is_empty($$ select * from worker.claim('w1', array['tests.eco']) $$, 'the waiting one is not reserved while its subject runs');

-- Finish: the run is recorded and the waiting one becomes reservable; a stranger cannot finish it.
select is(worker.finish((select id from ops.jobs where key = 'caso:1' and state = 'running'), 'outro'), false, 'another worker cannot finish it');
select is(worker.finish((select id from ops.jobs where key = 'caso:1' and state = 'running'), 'w1'), true, 'the worker finishes it');
select is((select outcome from ops.job_runs where key = 'caso:1'), 'done', 'the run is recorded as done');
select results_eq($$ select key, attempts from worker.claim('w1', array['tests.eco']) $$, $$ values ('caso:1', 1) $$, 'the waiting one runs next, once');

-- Fail: tried again later, then dead after the kind's attempts.
select is(worker.fail((select id from ops.jobs where key = 'caso:3'), 'w1', 'vendor_timeout'), 'retry', 'a failure is tried again');
select results_eq(
  $$ select state, run_at > now(), last_error_code from ops.jobs where key = 'caso:3' $$,
  $$ values ('queued', true, 'vendor_timeout') $$,
  'later, with the error code kept'
);
update ops.jobs set run_at = now(), attempts = 3 where key = 'caso:3';
select results_eq($$ select key from worker.claim('w1', array['tests.eco']) $$, $$ values ('caso:3') $$, 'reserved again when due');
select is(worker.fail((select id from ops.jobs where key = 'caso:3'), 'w1', 'vendor_timeout'), 'dead', 'past its attempts it dies');
select is((select state from ops.jobs where key = 'caso:3'), 'dead', 'a dead job stays as a row the operator sees');

-- Lane concurrency: the core lane at 1 takes one at a time.
update ops.lanes set concurrency = 1 where lane = 'core';
select private.enqueue('tests.eco', 'caso:5', tests.id('firm_a'));
select private.enqueue('tests.eco', 'caso:6', tests.id('firm_a'));
select is((select count(*)::int from worker.claim('w1', array['tests.eco'])), 0, 'a lane at its concurrency reserves nothing more');

-- The tick: the beat, a late schedule run once and moved a cadence on, an expired lease given back.
update ops.jobs set locked_until = now() - interval '1 second' where key = 'caso:1' and state = 'running';
select is(
  worker.tick('worker', array['tests.eco', 'tests.periodico'], 'teste', 'abc', array['core']) - 'next_due' - 'folded',
  '{"expired": 1, "scheduled": 1, "alerts": 1, "reconciled": 0}'::jsonb,
  'the tick schedules the late periodic kind once, gives back the expired lease and tells of the job that died'
);
select is(
  (worker.tick('worker', array['tests.nenhum']) ->> 'next_due')::timestamptz,
  (select min(locked_until) from ops.jobs where state = 'running'),
  'a process wakes for no kind it does not know, only for a lease that ends'
);
select is((select next_run from ops.schedules where kind = 'tests.periodico'), now() + interval '1 hour', 'the next run is a cadence from now');
select results_eq(
  $$ select state, last_error_code from ops.jobs where key = 'caso:1' $$,
  $$ values ('queued', 'lease_expired') $$,
  'the expired lease is queued again'
);
select ok((select at = now() from ops.worker_beats where process = 'worker'), 'the beat is written');

select * from finish();
