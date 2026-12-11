-- The AI layer's ledger (docs/PLANO.md 4.7; parity IA-001 to IA-009), with two firms: only the worker reserves and
-- finishes a run; a run refuses an unknown task, a lane the task does not allow, a person of another firm; it takes the
-- version in force; the end prices the tokens, the cache's included, and adds them to the firm's day; the same firm,
-- task, version and input is answered again without a call, and another firm's is its own run; an account refused
-- marks the provider down, tells the operators once and asks the check in five minutes, and the next runs wait; the
-- check brings it back and the waiting work forward; the month's quota passes to a person what a person waits on and
-- makes the rest wait; a job deferred keeps its attempt; a job that ends with its run open closes it as abandoned; a
-- version is immutable; the answers leave the runs at their time.
select plan(49);

select tests.two_firms();
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
select tests.keep('version', (
  select id from ai.prompt_versions where task = 'caso.documento.leitura' and is_active and module_key is null
));

-- ---------- Who may ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(
  $$ select worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('a', 64), 'ai-interactive') $$,
  '42501', null, 'a person reserves no run'
);
select throws_ok($$ select worker.ai_finish(gen_random_uuid(), 'succeeded') $$, '42501', null, 'nor finishes one');
select tests.sign_out();

-- ---------- The reservation ----------

select tests.as_worker();
select is(worker.ai_reserve(tests.id('firm_a'), 'tarefa.inexistente', repeat('a', 64), 'ai-interactive') ->> 'code',
  'task_unknown', 'an unknown task is refused');
select is(worker.ai_reserve(tests.id('firm_a'), 'caso.peca.minuta', repeat('a', 64), 'ai-interactive') ->> 'code',
  'lane_not_allowed', 'a lane the task does not allow is refused');
select is(
  worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('a', 64), 'ai-interactive', null, null, null,
    'file', 'f-1', tests.id('person_b')) ->> 'code',
  'requester_other_firm', 'a person of another firm is refused'
);
select throws_ok(
  $$ select worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', 'nao-e-hash', 'ai-interactive') $$,
  '23514', null, 'an input that is not a hash is refused'
);
select tests.keep('run1', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('a', 64),
  'ai-interactive', null, 41, null, 'file', 'f-1', tests.id('person_a')) ->> 'run_id')::uuid);
select tests.sign_out();
select isnt(tests.id('run1'), null, 'a run starts');
select results_eq(
  $$ select version_id, lane, job_id, status, requested_by from ai.runs where id = tests.id('run1') $$,
  $$ values (tests.id('version'), 'ai-interactive', 41::bigint, 'running', tests.id('person_a')) $$,
  'with the version in force, its lane, its job and who asked'
);

-- ---------- The end ----------

select tests.as_worker();
select is(
  worker.ai_finish(tests.id('run1'), 'succeeded', '{"tipo": "rg"}', null, 'claude-sonnet-5-5', 1000, 500, 2000, 400),
  '{"status": "succeeded", "priced": true, "cost_usd_micros": 8200, "approval": null, "shadow": false}'::jsonb,
  'the end prices input, output, cache read and cache write'
);
select is(
  worker.ai_finish(tests.id('run1'), 'failed', null, 'late', null) ->> 'status', 'succeeded',
  'a run is finished once'
);
select tests.sign_out();
select results_eq(
  $$ select status, output, cost_usd_micros, cache_read_tokens, cache_write_tokens, priced from ai.runs
     where id = tests.id('run1') $$,
  $$ values ('succeeded', '{"tipo": "rg"}'::jsonb, 8200::bigint, 2000, 400, true) $$,
  'the run keeps its answer, its tokens and its cost'
);
select ok((select output_until between now() + interval '29 days' and now() + interval '31 days' from ai.runs
  where id = tests.id('run1')), 'its answer for 30 days');
select results_eq(
  $$ select day, calls, unpriced_calls, tokens_in, tokens_out, cache_read_tokens, cache_write_tokens, cost_usd_micros
     from ai.spend_days where org_id = tests.id('firm_a') $$,
  $$ values (private.brasilia_today(), 1, 0, 1000::bigint, 500::bigint, 2000::bigint, 400::bigint, 8200::bigint) $$,
  'the firm''s day adds the call'
);

-- ---------- The content key ----------

select tests.as_worker();
select is(
  (select x - 'run_id' || jsonb_build_object('own_run', (x ->> 'run_id')::uuid is distinct from tests.id('run1'))
   from (select worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('a', 64), 'ai-background') x) s),
  jsonb_build_object('kind', 'replayed', 'replay_of', tests.id('run1'), 'output', '{"tipo": "rg"}'::jsonb,
                     'approval', null, 'shadow', false, 'own_run', true),
  'the same firm, task, version and input is the first answer, with no call, as a run of its own'
);
select is(worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('a', 64), 'ai-interactive') ->> 'kind',
  'started', 'another firm''s identical input is its own run (D29)');
select tests.keep('run_fake', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('c', 64),
  'ai-interactive') ->> 'run_id')::uuid);
select is(
  worker.ai_finish(tests.id('run_fake'), 'succeeded', '{"tipo": "cnh"}', null, 'fake', 10, 5, 0, 0),
  '{"status": "succeeded", "priced": false, "cost_usd_micros": 0, "approval": null, "shadow": false}'::jsonb,
  'a model with no price is unpriced, never free'
);
select tests.sign_out();
select results_eq(
  $$ select calls, unpriced_calls from ai.spend_days where org_id = tests.id('firm_a') and model = 'fake' $$,
  $$ values (1, 1) $$,
  'and counted apart on the firm''s day'
);

-- ---------- The prices ----------

select is(private.ai_cost('claude-haiku-5-5', 150000, 1000, 0, 0), 77500::bigint,
  'above a long context, the dearer price');
select is(private.ai_cost('claude-haiku-5-5', 1000, 1000, 0, 0), 600::bigint, 'under it, the usual one');
select is(private.ai_cost('gemini-3.6-flash', 1000, 1000, 0, 0, '2026-12-11'), 4500::bigint, 'a price before its change');
select is(private.ai_cost('gemini-3.6-flash', 1000, 1000, 0, 0, '2027-02-01'), 9000::bigint, 'and after it');
select is(private.ai_cost('modelo-sem-preco', 1000, 1000, 0, 0), null, 'a model with no price costs nothing known');

-- ---------- The provider down ----------

select tests.as_worker();
select tests.keep('run2', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('d', 64),
  'ai-interactive') ->> 'run_id')::uuid);
-- A second run already in flight when the provider falls.
select tests.keep('run3', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('e', 64),
  'ai-interactive') ->> 'run_id')::uuid);
select is(worker.ai_finish(tests.id('run2'), 'failed', null, 'provider_account') ->> 'status', 'failed',
  'an account refused is a failed run');
select tests.sign_out();
select ok((select down_since is not null from ai.provider_health where provider = 'anthropic'),
  'and marks the provider down');
select is((select count from ops.alerts where kind = 'ai_provider_down' and key = 'anthropic'), 1,
  'the operators are told once');
select ok((select run_at > now() + interval '4 minutes' from ops.jobs where kind = 'ai.provider_check'
  and key = 'anthropic' and state = 'queued'), 'the check is asked in five minutes');
select tests.as_worker();
select is(worker.ai_finish(tests.id('run3'), 'failed', null, 'provider_account') ->> 'status', 'failed',
  'a second refusal while down');
select tests.sign_out();
select is((select count from ops.alerts where kind = 'ai_provider_down' and key = 'anthropic'), 1,
  'tells nobody again');
select tests.as_worker();
select is(worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('f', 64), 'ai-interactive') ->> 'code',
  'provider_down', 'while down, the next runs wait');

-- A job that waited on the provider.
select private.enqueue('tests.eco', 'espera_ia');
select tests.sign_out();
update ops.jobs set run_at = now() + interval '5 minutes', last_error_code = 'provider_down' where key = 'espera_ia';
select tests.as_worker();
select is(worker.ai_provider_checked('anthropic', false, 'provider_account'), 'down', 'a check still refused keeps it down');
select is(worker.ai_provider_checked('anthropic', true), 'up', 'an answer brings it back');
select tests.sign_out();
select ok((select down_since is null from ai.provider_health where provider = 'anthropic'), 'the mark comes down');
select is((select count from ops.alerts where kind = 'ai_provider_up' and key = 'anthropic'), 1,
  'the operators are told it came back');
select ok((select run_at <= now() from ops.jobs where key = 'espera_ia'), 'and the work that waited is brought forward');

-- ---------- The quota ----------

update core.firm_entitlements set limits = limits || '{"ia_cota_mes_micros": 5000}' where org_id = tests.id('firm_b');
select tests.as_worker();
select tests.keep('run_b', (worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('1', 64),
  'ai-interactive') ->> 'run_id')::uuid);
select worker.ai_finish(tests.id('run_b'), 'succeeded', '{"tipo": "rg"}', null, 'claude-sonnet-5-5', 1000, 500, 0, 0);
select is(worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('2', 64), 'ai-interactive') ->> 'code',
  'quota_reached', 'past the month''s quota, what a person waits on passes to a person');
select set_config('tests.wait',
  worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('2', 64), 'ai-background')::text, true);
select is(worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('2', 64), 'ai-interactive') ->> 'kind',
  'started', 'another firm''s quota is its own');
select tests.sign_out();
select is(
  current_setting('tests.wait')::jsonb,
  jsonb_build_object('kind', 'wait', 'code', 'quota_reached',
    'until', private.brasilia_start((date_trunc('month', private.brasilia_today()) + interval '1 month')::date)),
  'and what nobody waits on waits for the next month'
);
update core.firm_entitlements set limits = limits || '{"ia_no_limite": "segue"}' where org_id = tests.id('firm_b');
select tests.as_worker();
select is(worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('2', 64), 'ai-interactive') ->> 'kind',
  'started', 'a plan that lets it go on goes on');

-- ---------- The job: deferred, or ended with its run open ----------

select tests.sign_out();
select set_config('tests.job', private.enqueue('tests.eco', 'adiado')::text, true);
select tests.as_worker();
select key from worker.claim('w1', array['tests.eco']);
select is(worker.defer(current_setting('tests.job')::bigint, 'w1', now() + interval '1 hour', 'provider_down'),
  'deferred', 'a job is deferred');
select tests.sign_out();
select results_eq(
  $$ select state, attempts, last_error_code from ops.jobs where key = 'adiado' $$,
  $$ values ('queued', 0, 'provider_down') $$,
  'queued again with its attempt given back'
);
select ok((select run_at > now() + interval '59 minutes' from ops.jobs where key = 'adiado'), 'for when it was asked');
select is((select outcome from ops.job_runs where key = 'adiado'), 'deferred', 'and its run recorded as deferred');

select set_config('tests.job2', private.enqueue('tests.eco', 'com_execucao')::text, true);
select tests.as_worker();
select key from worker.claim('w2', array['tests.eco']) where key = 'com_execucao';
select tests.keep('run4', (worker.ai_reserve(tests.id('firm_a'), 'caso.documento.leitura', repeat('9', 64),
  'ai-background', null, current_setting('tests.job2')::bigint) ->> 'run_id')::uuid);
select worker.fail(current_setting('tests.job2')::bigint, 'w2', 'handler_error', true);
select is(
  worker.ai_finish(tests.id('run4'), 'succeeded', '{"tipo": "rg"}', null, 'claude-sonnet-5-5', 100, 10, 0, 0)
    ->> 'status',
  'failed', 'a run its job left open closed as abandoned, and a late answer takes no effect'
);
select tests.sign_out();
select results_eq(
  $$ select status, error_code, output, tokens_in from ai.runs where id = tests.id('run4') $$,
  $$ values ('failed', 'abandoned', null::jsonb, 100) $$,
  'what the late call consumed is still recorded'
);

-- ---------- The version, immutable ----------

select throws_ok(
  $$ update ai.prompt_versions set system_prompt = 'Outra coisa.' where id = tests.id('version') $$,
  '55000', 'prompt_version_immutable', 'a version''s instructions never change'
);
select lives_ok(
  $$ update ai.prompt_versions set note = 'Nota de teste.' where id = tests.id('version') $$,
  'its note may'
);
select throws_ok(
  $$ delete from ai.prompt_versions where id = tests.id('version') $$,
  '23503', 'prompt_version_used', 'a version a run used is never deleted'
);

-- ---------- The answers leave at their time ----------

update ai.runs set output_until = now() - interval '1 minute' where id = tests.id('run1');
select tests.as_worker();
select is(worker.ai_output_retention(), 1, 'an answer past its time leaves the run');
select tests.sign_out();
select is((select output from ai.runs where id = tests.id('run1')), null, 'and only it');

select * from finish();
