-- What a firm uses of its tier (parity ID-054, IA-006), with two firms: the daily measure of every firm in one run
-- (its people and open invitations beside the seats its plan allows, written again by a second run of the day, the
-- rows past 13 months taken out); the line of the ceiling opened at the first share and closed under it, by the same
-- predicate the hourly check reads; the bell of who manages the firm and who decides for it rung once a month at each
-- share, for the seats and for the AI the plan includes, never for a lawyer; what "Consumo da faixa" reads, the AI's
-- runs of the month counted by task and never a task in the shadow; and nothing across firms.
select plan(16);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{}'::jsonb from core.firms f where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
update core.firm_entitlements set limits = '{"assentos_max": 2, "ia_cota_mes_micros": 1000000}'::jsonb
where org_id = tests.id('firm_a');
update core.firm_entitlements set limits = '{}'::jsonb where org_id = tests.id('firm_b');
insert into billing.usage_days (org_id, day, people, invitations, seats_max)
values (tests.id('firm_a'), private.brasilia_today() - interval '14 months', 1, 0, 2);

-- ---------- The day's measure ----------

select tests.as_worker();
select ok(worker.usage_day() >= 2, 'the daily measure runs for every firm at once');
select tests.sign_out();
select results_eq(
  $$ select people, invitations, seats_max from billing.usage_days where org_id = tests.id('firm_a') $$,
  $$ values (2, 0, 2) $$,
  'today''s row of a firm: its people and open invitations beside its seats, and the row past 13 months gone'
);
select results_eq(
  $$ select people, seats_max from billing.usage_days where org_id = tests.id('firm_b') $$,
  $$ values (1, null::int) $$,
  'a firm whose plan sets no seats is measured too'
);
select results_eq(
  $$ select subject_type, subject_id, detail from ops.attention where kind = 'billing.ceiling' $$,
  format($$ values ('limit', 'assentos_max', '{"max": 2, "used": 2, "share": 100}'::jsonb) $$),
  'the full team opens the line of the ceiling, for its firm alone'
);
select results_eq(
  $$ select user_id, message_key from msg.notifications where kind = 'billing.ceiling' order by message_key $$,
  $$ values (tests.id('person_a'), 'escritorio.notice_seats_full') $$,
  'the bell of who manages the firm rings at the highest share reached, never a lawyer''s'
);

select tests.as_worker();
select worker.usage_day();
select tests.sign_out();
select is((select count(*)::int from billing.usage_days where org_id = tests.id('firm_a')), 1,
  'a second run of the day writes the same row again');
select is((select count(*)::int from msg.notifications where kind = 'billing.ceiling'), 1,
  'and the bell rings once a month for each share');
select is(worker.attention_reconcile('billing.ceiling'), 0, 'the hourly check finds nothing to correct');

-- ---------- The AI the plan includes ----------

insert into ai.spend_days (org_id, day, task, model, calls, cost_usd_micros)
values (tests.id('firm_a'), private.brasilia_today(), 'escritorio.personalidade', 'modelo-teste', 3, 850000);
select tests.as_worker();
select worker.usage_day();
select tests.sign_out();
select is(
  (select count(*)::int from msg.notifications
   where user_id = tests.id('person_a') and message_key = 'escritorio.notice_ai_near'
     and params ->> 'percent' = '80'),
  1,
  'past 80% of the AI the plan includes, the bell says it'
);

-- ---------- Under the share, the line closes ----------

delete from core.memberships where org_id = tests.id('firm_a') and user_id = tests.id('lawyer_a');
select tests.as_worker();
select worker.usage_day();
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'billing.ceiling'), 0,
  'a seat freed takes the team under the share, and the line closes');
select is(worker.attention_reconcile('billing.ceiling'), 0, 'with nothing for the hourly check to correct');

-- ---------- What "Consumo da faixa" reads ----------

insert into ai.runs (org_id, task, version_id, lane, input_hash, status, finished_at, started_at)
select tests.id('firm_a'), v.task, v.id, 'ai-interactive', repeat('a', 64), s, now(), now()
from (select task, id from ai.prompt_versions where task = 'escritorio.personalidade' limit 1) v
cross join (values ('succeeded'), ('succeeded'), ('failed')) x(s);
insert into ai.runs (org_id, task, version_id, lane, input_hash, status, finished_at, started_at)
select tests.id('firm_a'), v.task, v.id, 'ai-interactive', repeat('b', 64), 'succeeded', now(),
       now() - interval '40 days'
from (select task, id from ai.prompt_versions where task = 'escritorio.personalidade' limit 1) v;

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select people, invitations, seats_max, ai_share, jsonb_array_length(ai_tasks) from api.usage_view() $$,
  $$ values (1, 0, 2, 85, 1) $$,
  'the card reads the seats now, the AI''s share of the month and its tasks'
);
select results_eq(
  $$ select (t ->> 'task'), (t ->> 'runs')::int, (t ->> 'failed')::int from api.usage_view(), jsonb_array_elements(ai_tasks) t $$,
  $$ values ('escritorio.personalidade', 3, 1) $$,
  'the month''s runs counted by task, the failed among them, never one of another month'
);
select is_empty($$ select * from billing.usage_days where org_id <> tests.id('firm_a') $$,
  'the firm reads its own measures alone');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select seats_max, ai_share, ai_tasks from api.usage_view() $$,
  $$ values (null::int, null::int, '[]'::jsonb) $$,
  'the other firm reads no seats limit, no quota and no run of the first'
);
select tests.sign_out();
select is_empty($$ select * from api.usage_view() $$, 'nobody signed in reads nothing');

select * from finish();
