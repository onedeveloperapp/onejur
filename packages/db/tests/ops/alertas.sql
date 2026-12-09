-- The alerts to the operators (docs/PLANO.md 4.5): a condition past its limit becomes one e-mail per condition and
-- hour, through a notice reserved to the operators and a job of the lane send that carries the numbers; a job that
-- dies is a condition too. The notice belongs to no firm, and neither of the two firms reads it.
select plan(18);

select tests.two_firms();

-- Under the limit, nothing.
select private.alert_count('app_failure', 'action:/casos/abrir', '23505') from generate_series(1, 4);
select is(private.alerts_raise(), 0, 'four failures in a window are under the limit of five');
select is((select count(*)::int from ops.outbound_notices where kind = 'ops.alert'), 0, 'and reserve nothing');

-- At the limit: one notice to the operators, and one job keyed by it with the numbers.
select private.alert_count('app_failure', 'action:/casos/abrir', '23505');
select is(private.alerts_raise(), 1, 'the fifth failure raises the alert');
select is(
  (select recipient || ' ' || channel || ' ' || subject_id from ops.outbound_notices where kind = 'ops.alert'),
  'operators email app_failure:action:/casos/abrir',
  'to the operators, by e-mail, naming the condition'
);
select is((select org_id from ops.outbound_notices where kind = 'ops.alert'), null, 'of no firm');
select is(
  (select key from ops.jobs where kind = 'ops.email_send'),
  (select id::text from ops.outbound_notices where kind = 'ops.alert'),
  'the e-mail is a job keyed by the notice'
);
select is(
  (select params - 'window_start' from ops.outbound_notices where kind = 'ops.alert'),
  '{"alert": "app_failure", "key": "action:/casos/abrir", "code": "23505", "count": 5}'::jsonb,
  'whose notice carries the numbers, so every try, and a send the net asks again, writes the same e-mail'
);

-- Once per condition and hour.
select private.alert_count('app_failure', 'action:/casos/abrir', '23505');
select is(private.alerts_raise(), 0, 'a window already told is not told again');
select set_config(
  'tests.other_window',
  (select (case when extract(minute from w) >= 15 then w - interval '15 minutes' else w + interval '15 minutes' end)::text
   from (select date_bin(interval '15 minutes', now(), timestamptz '2000-01-01') as w) b),
  true
);
insert into ops.alerts (kind, key, window_start, code, count)
values ('app_failure', 'action:/casos/abrir', current_setting('tests.other_window')::timestamptz, '23505', 9);
select is(private.alerts_raise(), 0, 'another window of the same hour is not told again');
select ok(
  (select sent_at is not null from ops.alerts where window_start = current_setting('tests.other_window')::timestamptz),
  'and is closed as told'
);

-- Another route is another condition, and the limit is the operator's data.
select private.alert_count('app_failure', 'route:/inicio', 'Error') from generate_series(1, 5);
select is(private.alerts_raise(), 1, 'another route is another condition');
update ref.settings set value = '10' where key = 'alert_app_failure';
select private.alert_count('app_failure', 'route:/kit', 'Error') from generate_series(1, 5);
select is(private.alerts_raise(), 0, 'the limit comes from ref.settings');

-- A job that dies is told at once, by the tick.
select private.enqueue('tests.eco', 'morre', null);
select tests.as_worker();
select key from worker.claim('w1', array['tests.eco']);
select tests.sign_out();
select is(worker.fail((select id from ops.jobs where key = 'morre'), 'w1', 'vendor_down', false), 'dead', 'a job dies');
select is(
  (select count || ' ' || code from ops.alerts where kind = 'job_dead' and key = 'tests.eco'),
  '1 vendor_down',
  'and is counted as an alert, with its code'
);
select tests.as_worker();
select is((worker.tick('w1', array['tests.eco']) ->> 'alerts')::int, 1, 'the tick tells the operators');
select tests.sign_out();

-- Nobody else raises alerts, and no firm reads the platform's notices.
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select private.alerts_raise() $$, '42501', null, 'a person cannot raise alerts');
select is((select count(*)::int from ops.outbound_notices where kind = 'ops.alert'), 0, 'nor read the alerts to the operators');
select tests.sign_out();
select tests.as_worker();
select throws_ok($$ select private.alerts_raise() $$, '42501', null, 'the worker raises them only through the tick');
select tests.sign_out();

select * from finish();
