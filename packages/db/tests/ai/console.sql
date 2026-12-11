-- The AI's cost per firm and the operator's console of AI (docs/PLANO.md F2.4; parity IA-071 to IA-073, IA-016, IA-A01),
-- with two firms: the operator reads the cost by day of the platform and of each firm, by task and by model, the calls
-- with no price apart; a firm's month in its dossier; a person of a firm reads none of it; the line of a firm that used
-- 80% of the AI its plan includes opens in the step that sums a run's cost, for who manages it, and leaves once the
-- share falls or the month ends; the worker of production says which keys it holds; the console reads the providers,
-- the tasks, the decisions and the measure; the operator writes the exchange rate and a model's price, audited.
select plan(41);

select tests.two_firms();
insert into core.firm_entitlements (org_id, plan_key, source, limits)
select f.id, 'cortesia', 'founding', '{"assentos_max": 10}'::jsonb from core.firms f
where f.id in (tests.id('firm_a'), tests.id('firm_b'))
on conflict (org_id) do nothing;
select tests.operator();
insert into ai.spend_days (org_id, day, task, model, calls, unpriced_calls, tokens_in, tokens_out, cost_usd_micros)
values
  (tests.id('firm_a'), private.brasilia_today(), 'caso.documento.leitura', 'claude-sonnet-5-5', 3, 0, 300, 30, 900),
  (tests.id('firm_a'), private.brasilia_today() - 1, 'caso.documento.leitura', 'claude-sonnet-5-5', 1, 0, 100, 10, 300),
  (tests.id('firm_b'), private.brasilia_today(), 'atendimento.conversa', 'gemini-3.6-flash', 2, 2, 50, 5, 0),
  (tests.id('firm_b'), private.brasilia_today() - 40, 'atendimento.conversa', 'claude-haiku-5-5', 9, 0, 9, 9, 99999);

-- ---------- Only the operator ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.ai_spend(30) $$, '42501', null, 'a person of a firm reads no cost');
select throws_ok($$ select admin.ai_console() $$, '42501', null, 'nor the console');
select tests.sign_out();

-- ---------- The cost by day ----------

select tests.as_operator();
select set_config('tests.spend', admin.ai_spend(30)::text, true);
select set_config('tests.month_a', admin.firm_ai_month(tests.id('firm_a'))::text, true);
select set_config('tests.console', admin.ai_console()::text, true);
select throws_ok($$ select admin.firm_ai_month(gen_random_uuid()) $$, 'P0002', 'firm_not_found', 'of a firm that exists');
select tests.sign_out();
select is(jsonb_array_length(current_setting('tests.spend')::jsonb -> 'days'), 2, 'the platform''s cost on two days');
select is((current_setting('tests.spend')::jsonb -> 'days' -> 1 ->> 'cost')::int, 900, 'today''s, both firms');
select is(
  (select array_agg(f ->> 'id' order by ord) from jsonb_array_elements(current_setting('tests.spend')::jsonb -> 'firms')
   with ordinality x (f, ord)),
  array[tests.id('firm_a')::text, tests.id('firm_b')::text], 'each firm, the dearer first'
);
select is(jsonb_array_length(current_setting('tests.spend')::jsonb -> 'firms' -> 0 -> 'days'), 2,
  'with its cost by day');
select is((current_setting('tests.spend')::jsonb -> 'firms' -> 1 ->> 'unpriced')::int, 2,
  'the calls with no price apart');
select is((current_setting('tests.spend')::jsonb -> 'firms' -> 1 ->> 'cost')::int, 0,
  'a day out of the window is left out');
select is(jsonb_array_length(current_setting('tests.spend')::jsonb -> 'tasks'), 2, 'by task');
select is(jsonb_array_length(current_setting('tests.spend')::jsonb -> 'models'), 2, 'by model');
select is(current_setting('tests.spend')::jsonb -> 'usd_brl', 'null'::jsonb, 'dollars only, with no exchange rate');
select is((current_setting('tests.month_a')::jsonb ->> 'cost')::int,
  case when date_trunc('month', private.brasilia_today()) = date_trunc('month', private.brasilia_today() - 1)
       then 1200 else 900 end,
  'a firm''s month in its dossier');
select is(current_setting('tests.month_a')::jsonb -> 'share', 'null'::jsonb, 'with no share while the plan names no quota');

-- ---------- The console ----------

select is(jsonb_array_length(current_setting('tests.console')::jsonb -> 'providers'), 2, 'each provider''s health');
select is(jsonb_array_length(current_setting('tests.console')::jsonb -> 'tasks'), 52, 'each task');
select is(jsonb_array_length(current_setting('tests.console')::jsonb -> 'decisions'), 25, 'each decision');
select is(current_setting('tests.console')::jsonb -> 'accuracy', '[]'::jsonb, 'the measure, with nothing decided yet');
select ok(current_setting('tests.console')::jsonb -> 'prices' ? 'claude-opus-5-5', 'the prices');
select is(
  (select t -> 'general' ->> 'model' from jsonb_array_elements(current_setting('tests.console')::jsonb -> 'tasks') t
   where t ->> 'key' = 'caso.documento.leitura'),
  (select model from ai.prompt_versions where task = 'caso.documento.leitura' and is_active and module_key is null),
  'a task with its version in force'
);

-- ---------- The keys production holds ----------

select tests.as_worker();
select is(worker.ai_provider_keys('{"anthropic": true, "gemini": false}'), 2, 'the worker says which keys it holds');
select tests.sign_out();
select results_eq($$ select provider, has_key from ai.provider_health order by provider $$,
  $$ values ('anthropic', true), ('gemini', false) $$, 'and the console reads it');

-- ---------- 80% of the AI the plan includes ----------

update core.firm_entitlements set limits = limits || '{"ia_cota_mes_micros": 1000}' where org_id = tests.id('firm_a');
select is(private.ai_quota_share(tests.id('firm_b')), null, 'a plan with no quota has no share');
select is(private.ai_quota_check(tests.id('firm_a')) >= 80, true, 'firm A used more than 80% of its month');
select results_eq(
  $$ select a.subject_id, k.needs from ops.attention a join ref.attention_kinds k using (kind)
     where a.kind = 'ai.quota_high' $$,
  $$ values (to_char(date_trunc('month', private.brasilia_today()), 'YYYY-MM'), array['manages']) $$,
  'a line for the month, for who manages the firm'
);
select tests.as_worker();
select is(worker.attention_reconcile('ai.quota_high'), 0, 'which the hourly check finds as it should be');
select tests.sign_out();
delete from ops.attention where kind = 'ai.quota_high';
select tests.as_worker();
select is(worker.attention_reconcile('ai.quota_high'), 1, 'and opens if a command missed it');
select tests.sign_out();
update core.firm_entitlements set limits = limits || '{"ia_cota_mes_micros": 50000}' where org_id = tests.id('firm_b');
select tests.as_worker();
select tests.keep('run_q', (worker.ai_reserve(tests.id('firm_b'), 'caso.documento.leitura', repeat('7', 64),
  'ai-background') ->> 'run_id')::uuid);
select set_config('tests.fin', worker.ai_finish(tests.id('run_q'), 'succeeded', '{}', null, 'claude-haiku-5-5', 500000,
  0, 0, 0)::text, true);
select tests.sign_out();
select ok(exists (select 1 from ops.attention where kind = 'ai.quota_high' and org_id = tests.id('firm_b')),
  'the run that crossed 80% opens the line in its own step');
update core.firm_entitlements set limits = limits || '{"ia_cota_mes_micros": 1000000000}'
where org_id = tests.id('firm_a');
select private.attention_open('ai.quota_high', tests.id('firm_b'), 'month', '2000-01');
select tests.as_worker();
select is(worker.attention_reconcile('ai.quota_high'), 0, 'the hourly check leaves the closing to the close');
select is(worker.ai_quota_lines(), 2, 'which takes a raised quota''s line and an ended month''s');
select tests.sign_out();
select results_eq($$ select org_id from ops.attention where kind = 'ai.quota_high' $$,
  format('values (%L::uuid)', tests.id('firm_b')), 'and keeps the one that still waits');

-- ---------- The exchange rate and a model's price ----------

select tests.as_operator();
select throws_ok($$ select admin.set_ai_usd_brl(0.1, 'Câmbio de ensaio') $$, '22023', 'rate_invalid',
  'an exchange rate that makes sense');
select throws_ok($$ select admin.set_ai_usd_brl(5.5, 'curto') $$, '22023', 'note_invalid', 'with a note');
select is(admin.set_ai_usd_brl(5.5, 'Câmbio de ensaio do dia'), 'changed', 'the operator writes the rate');
select is(admin.set_ai_usd_brl(5.5, 'Câmbio de ensaio do dia'), 'unchanged', 'once');
select throws_ok($$ select admin.set_ai_price('claude-haiku-5-5', 1, 5, null, null, 'http://exemplo.test',
  'Preço de ensaio') $$, '22023', 'source_invalid', 'a price says the page it was read on');
select throws_ok($$ select admin.set_ai_price('claude-haiku-5-5', -1, 5, null, null, 'https://exemplo.test/precos',
  'Preço de ensaio') $$, '22023', 'price_invalid', 'a price that makes sense');
select is(admin.set_ai_price('claude-haiku-5-5', 1, 5, null, null, 'https://exemplo.test/precos', 'Preço de ensaio'),
  'changed', 'the operator writes a model''s price');
select tests.sign_out();
select is(private.ai_cost('claude-haiku-5-5', 10000, 0, 0, 0), 10000::bigint, 'which the next call is priced by');
select ok((select value -> 'models' -> 'claude-haiku-5-5' ? 'longContext' from ref.settings where key = 'ai_prices'),
  'the dearer price above a long context stays');
select is(
  (select array_agg(action order by action) from (select distinct action from ops.audit_events
   where action in ('admin.ai_usd_brl', 'admin.ai_price')) a),
  array['admin.ai_price', 'admin.ai_usd_brl'], 'each in the trail'
);

select * from finish();
