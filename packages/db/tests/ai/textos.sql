-- A new text of a task from the console and the executor's check (docs/PLANO.md F2.4, the second part; parity IA-011,
-- IA-029, IA-A02), with two firms: a schema that lost a key the code reads is refused with its paths, at any depth;
-- the general text goes into force at once, a module's only for a task the module pins and only through the module's
-- next version; a provider production has no key for is refused; a person of a firm writes nothing; the check runs in
-- the firm the operator chose, one waiting at a time, its job carrying no firm, finished once, and its net enqueues
-- what has no job and closes as lost what waited a day.
select plan(35);

select tests.two_firms();
select tests.operator();

-- ---------- What a schema lost ----------

create function pg_temp.lost(p_old text, p_new text) returns text[]
language sql as $$ select private.schema_lost(p_old::jsonb, p_new::jsonb) $$;

select is(pg_temp.lost(
  '{"type":"object","required":["a"],"properties":{"a":{"type":"string"}}}',
  '{"type":"object","required":["a","b"],"properties":{"a":{"type":"string"},"b":{"type":"integer"}}}'),
  '{}'::text[], 'a key added is free');
select is(pg_temp.lost(
  '{"type":"object","required":["a","b"],"properties":{"a":{"type":"string"},"b":{"type":"string"}}}',
  '{"type":"object","required":["a"],"properties":{"a":{"type":"string"},"b":{"type":"string"}}}'),
  array['b'], 'a key no longer required is lost');
select is(pg_temp.lost(
  '{"type":"object","required":["a"],"properties":{"a":{"type":"string"}}}',
  '{"type":"object","required":["a"],"properties":{"a":{"type":"integer"}}}'),
  array['a'], 'so is one of another type');
select is(pg_temp.lost(
  '{"type":"object","required":["d"],"properties":{"d":{"type":"object","required":["cpf","nome"],"properties":{"cpf":{"type":"string"},"nome":{"type":"string"}}}}}',
  '{"type":"object","required":["d"],"properties":{"d":{"type":"object","required":["nome"],"properties":{"nome":{"type":"string"}}}}}'),
  array['d.cpf'], 'at any depth');
select is(pg_temp.lost(
  '{"type":"object","required":["t"],"properties":{"t":{"type":"array","items":{"type":"object","required":["voo"],"properties":{"voo":{"type":"string"}}}}}}',
  '{"type":"object","required":["t"],"properties":{"t":{"type":"array","items":{"type":"object","required":[],"properties":{"voo":{"type":"string"}}}}}}'),
  array['t[].voo'], 'and in a list of objects');
select is(pg_temp.lost(
  '{"type":"object","required":["s"],"properties":{"s":{"type":"string","enum":["sim","nao"]}}}',
  '{"type":"object","required":["s"],"properties":{"s":{"type":"string","enum":["sim"]}}}'),
  '{}'::text[], 'a closed list may narrow');
select is(pg_temp.lost(
  '{"type":"object","required":["s"],"properties":{"s":{"type":"string","enum":["sim","nao"]}}}',
  '{"type":"object","required":["s"],"properties":{"s":{"type":"string","enum":["sim","nao","talvez"]}}}'),
  array['s'], 'never take a value the code does not know');

-- ---------- A new text ----------

select tests.keep('general_v1', (select id from ai.prompt_versions
  where task = 'caso.relato.cronologia' and module_key is null and is_active));
select set_config('tests.schema', (select output_schema::text from ai.prompt_versions
  where id = tests.id('general_v1')), false);

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.write_prompt_version('caso.relato.cronologia', null, 'anthropic', 'claude-opus-5-5',
  'low', 4096, 'Um texto', current_setting('tests.schema')::jsonb, 'Uma nota de teste') $$, '42501', null,
  'a person of a firm writes no text');
select tests.sign_out();

select tests.as_operator();
select throws_ok($$ select admin.write_prompt_version('caso.relato.cronologia', null, 'anthropic', 'claude-opus-5-5',
  'low', 4096, 'Um texto', '{"type":"object","required":[],"properties":{}}', 'Uma nota de teste') $$,
  '22023', 'schema_lost', 'a schema that lost what the code reads is refused');
select throws_ok($$ select admin.write_prompt_version('caso.relato.cronologia', null, 'anthropic', 'claude-opus-5-5',
  null, 4096, 'Um texto', current_setting('tests.schema')::jsonb, 'Uma nota de teste') $$,
  '22023', 'effort_invalid', 'a model of Anthropic says its effort');
select throws_ok($$ select admin.write_prompt_version('caso.relato.cronologia', null, 'anthropic', 'claude-opus-5-5',
  'low', 4096, 'Um texto', current_setting('tests.schema')::jsonb, 'curta') $$,
  '22023', 'note_invalid', 'with a note');
select throws_ok($$ select admin.write_prompt_version('site.artigo', 'passageiro', 'anthropic', 'claude-opus-5-5',
  'low', 4096, 'Um texto', '{"type":"object"}', 'Uma nota de teste') $$,
  '22023', 'module_task', 'a module''s text only of a task the module pins');
select set_config('tests.v2', admin.write_prompt_version('caso.relato.cronologia', null, 'anthropic',
  'claude-sonnet-5-5', 'medium', 4096, 'O texto geral novo', current_setting('tests.schema')::jsonb, 'Uma nota de teste')::text,
  true);
select set_config('tests.m1', admin.write_prompt_version('caso.relato.cronologia', 'passageiro', 'anthropic',
  'claude-opus-5-5', 'high', 8192, 'O texto do módulo', current_setting('tests.schema')::jsonb, 'O texto do passageiro')::text,
  true);
select set_config('tests.task', admin.ai_task('caso.relato.cronologia')::text, true);
select tests.sign_out();

select is(current_setting('tests.v2')::int,
  (select max(version) from ai.prompt_versions where task = 'caso.relato.cronologia' and module_key is null),
  'the general text gets the next number');
select is((select version from ai.prompt_versions
  where task = 'caso.relato.cronologia' and module_key is null and is_active), current_setting('tests.v2')::int,
  'and goes into force at once');
select is((select is_active from ai.prompt_versions where id = tests.id('general_v1')), false,
  'the one before it kept, out of force');
select is(current_setting('tests.m1')::int, 1, 'a module''s text is the module''s first');
select is(
  (select system_prompt from ai.prompt_versions v
   where v.id = (private.module_snapshot('passageiro') -> 'prompts' ->> 'caso.relato.cronologia')::uuid),
  'O texto do módulo', 'which a version of the module prepared now would hold'
);
select is(
  (select system_prompt from ai.prompt_versions
   where id = private.module_prompt(tests.id('firm_b'), 'caso.relato.cronologia', 'passageiro', null)),
  null, 'and reaches no work before a version of the module is published'
);
select is(jsonb_array_length(current_setting('tests.task')::jsonb -> 'versions'),
  (select count(*)::int from ai.prompt_versions where task = 'caso.relato.cronologia'), 'the task''s page reads every version');
select is(current_setting('tests.task')::jsonb -> 'modules' -> 0 ->> 'key', 'passageiro', 'and the modules that pin it');
insert into ai.runs (org_id, task, version_id, lane, input_hash, status, error_code, finished_at)
select tests.id('firm_a'), 'caso.relato.cronologia', v.id, 'ai-background', repeat('c', 64), 'failed', 'output_truncated', now()
from ai.prompt_versions v where v.task = 'caso.relato.cronologia' and v.module_key is null and v.is_active;
select tests.as_operator();
select is(
  (select (v ->> 'cut')::int from jsonb_array_elements(admin.ai_task('caso.relato.cronologia') -> 'versions') v
   where (v ->> 'active')::boolean and v ->> 'module' is null),
  1, 'each version says how many of its answers the ceiling cut');
select tests.sign_out();
select ok(exists (select 1 from ops.audit_events where action = 'admin.prompt_version_written'), 'each in the trail');

update ai.provider_health set has_key = false where provider = 'gemini';
select tests.as_operator();
select throws_ok($$ select admin.write_prompt_version('caso.relato.cronologia', null, 'gemini', 'gemini-3.6-flash',
  null, 4096, 'Um texto', current_setting('tests.schema')::jsonb, 'Uma nota de teste') $$,
  '22023', 'provider_without_key', 'never a provider production holds no key for');
select tests.sign_out();

-- ---------- The executor's check ----------

select tests.as_operator();
select throws_ok($$ select admin.ai_check(gen_random_uuid()) $$, 'P0002', 'firm_not_found', 'in a firm that exists');
select tests.keep('check', admin.ai_check(tests.id('firm_a')));
select throws_ok($$ select admin.ai_check(tests.id('firm_a')) $$, '55000', 'check_waiting', 'one waiting at a time');
select set_config('tests.console', admin.ai_console()::text, true);
select tests.sign_out();

select results_eq($$ select org_id, lane from ops.jobs where kind = 'ai.check' $$,
  $$ values (null::uuid, 'ai-interactive') $$, 'its job, on the interactive lane, carries no firm');
select is(current_setting('tests.console')::jsonb -> 'checks' -> 0 ->> 'status', 'waiting', 'the console reads it');
select ok(jsonb_array_length(current_setting('tests.console')::jsonb -> 'firms') >= 2, 'with the firms to choose from');

select tests.as_worker();
select is(worker.ai_check_target(tests.id('check')) ->> 'org_id', tests.id('firm_a')::text,
  'the row names the firm the check runs in');
select is(worker.ai_check_done(tests.id('check'), null, false, 'provider_not_configured'), true, 'what came of it');
select is(worker.ai_check_done(tests.id('check'), null, true, null), false, 'once');
select is(worker.ai_check_target(tests.id('check')), null, 'a check that ended is not run again');
select tests.sign_out();
select results_eq($$ select status, code from ai.checks where id = tests.id('check') $$,
  $$ values ('failed', 'provider_not_configured') $$, 'with the code of the failure');

delete from ops.jobs where kind = 'ai.check';
insert into ai.checks (org_id) values (tests.id('firm_b'));
insert into ai.checks (org_id, requested_at) values (tests.id('firm_a'), now() - interval '2 days');
select tests.as_worker();
select is(worker.reconcile_ai_check(), 1, 'the net enqueues a waiting check with no job');
select tests.sign_out();
select results_eq($$ select status, code from ai.checks where requested_at < now() - interval '1 day' $$,
  $$ values ('failed', 'lost') $$, 'and closes as lost one that waited a day');

select * from finish();
