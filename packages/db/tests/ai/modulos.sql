-- The module versioned as data (docs/PLANO.md F2.3; parity IA-025 to IA-031), with two firms, B with the passenger
-- module: the tasks a module's version pins; what a version prepared now holds (the module's own text where one is in
-- force, else the general one); only the operator prepares, publishes, withdraws and discards, with a note, audited;
-- one draft per module; a published version is never edited nor deleted; a case of a fixture is stamped with the
-- latest published version; a module's work reads the version its version pins, only in a firm with the module; a
-- text written for the module reaches nothing until a version that carries it is published; a case keeps the version
-- it was opened under, and one withdrawn for a defect sends it to the latest published, never the last one.
select plan(42);

select tests.two_firms();
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_b'), 'passageiro');
select tests.operator();
select tests.keep('general', (select id from ai.prompt_versions
  where task = 'caso.documento.leitura' and is_active and module_key is null));
select tests.keep('duvida', (select id from ai.prompt_versions
  where task = 'atendimento.duvida' and is_active and module_key = 'passageiro'));

-- A case of a fixture: what F3's cases put under their insert.
create temp table fixture_cases (
  id int generated always as identity primary key,
  org_id uuid not null,
  module_key text,
  module_version_id uuid
);
create trigger fixture_cases_stamp before insert on fixture_cases
  for each row execute function private.stamp_module_version();

-- The version of instructions a module's work of a firm reads, by the version it was opened under; or the refusal.
create function pg_temp.reads(p_org uuid, p_task text, p_version uuid, p_n int) returns text
language sql as $$
  select coalesce(r ->> 'version_id', r ->> 'code')
  from worker.ai_reserve(p_org => p_org, p_task => p_task, p_input_hash => encode(sha256(p_n::text::bytea), 'hex'),
    p_lane => 'ai-background', p_module_key => 'passageiro', p_module_version => p_version) as r
$$;

-- ---------- What a version pins, and what it would hold now ----------

select is((select cardinality(version_tasks) from ref.modules where key = 'passageiro'), 14,
  'the passenger module pins 14 tasks');
select is_empty($$ select unnest(version_tasks) from ref.modules except select key from ai.tasks $$,
  'every task a module pins is a task');
select is(private.module_snapshot('passageiro') -> 'prompts' ->> 'caso.documento.leitura', tests.id('general')::text,
  'a task with no text of the module pins the general one');
select is(private.module_snapshot('passageiro') -> 'prompts' ->> 'atendimento.duvida', tests.id('duvida')::text,
  'a task with a text of the module pins that one');
select is(private.module_snapshot('trabalhista'), '{"documents": {}, "prompts": {}, "pieces": {}}'::jsonb,
  'a module that pins nothing holds nothing yet');

-- ---------- Before any version ----------

select is(pg_temp.reads(tests.id('firm_b'), 'caso.documento.leitura', null, 1), tests.id('general')::text,
  'with no published version the module''s work reads the general text');
select is(pg_temp.reads(tests.id('firm_b'), 'atendimento.duvida', null, 2), 'version_missing',
  'and a task with only a text of the module waits for a version that carries it');

-- ---------- Only the operator ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.draft_module_version('passageiro', 'Uma versão') $$, '42501', null,
  'a person of a firm prepares no version');
select throws_ok($$ select admin.module_versions() $$, '42501', null, 'nor reads them');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.draft_module_version('passageiro', 'ab') $$, '22023', 'note_invalid',
  'a version says what changed');
select throws_ok($$ select admin.draft_module_version('nenhum', 'Uma versão') $$, 'P0002', 'module_unknown',
  'of a module that exists');
select is(admin.draft_module_version('passageiro', 'Primeira versão de ensaio'), 1, 'the operator prepares version 1');
select is(admin.draft_module_version('passageiro', 'Primeira versão de ensaio, de novo'), 1,
  'preparing again replaces the draft');
select tests.sign_out();
select is((select count(*)::int from ref.module_versions where module_key = 'passageiro' and status = 'draft'), 1,
  'one draft per module');
select tests.keep('v1', (select id from ref.module_versions where module_key = 'passageiro' and version = 1));
select is(pg_temp.reads(tests.id('firm_b'), 'atendimento.duvida', null, 3), 'version_missing',
  'a draft reaches no work');
select tests.as_operator();
select is(admin.publish_module_version(tests.id('v1')), 1, 'the operator publishes it');
select throws_ok(format('select admin.publish_module_version(%L)', tests.id('v1')), '55000', 'not_a_draft',
  'once');
select is(jsonb_array_length(admin.module_versions()), 3, 'the console reads every module');
select is(
  (select m -> 'prompts' -> (tests.id('duvida')::text) ->> 'version' from jsonb_array_elements(admin.module_versions()) m
   where m ->> 'key' = 'passageiro'),
  '2', 'with the number of each version of instructions a manifest names'
);
select tests.sign_out();

-- ---------- A published version is immutable ----------

select ok((select published_at is not null and published_by = tests.id('operator') from ref.module_versions
  where id = tests.id('v1')), 'published, by whom and when');
select throws_ok(format('update ref.module_versions set manifest = %L where id = %L',
  '{"documents": {}, "prompts": {}, "pieces": {}}', tests.id('v1')), '55000', 'version_released',
  'a published version is never edited');
select throws_ok(format('delete from ref.module_versions where id = %L', tests.id('v1')), '55000', 'version_released',
  'nor deleted');
select throws_ok(format('update ref.module_versions set status = %L, published_at = null where id = %L', 'draft',
  tests.id('v1')), '55000', 'version_transition', 'nor taken back to a draft');

-- ---------- A case is stamped, and its work reads its version ----------

insert into fixture_cases (org_id, module_key) values (tests.id('firm_b'), 'passageiro');
insert into fixture_cases (org_id, module_key) values (tests.id('firm_a'), null);
select is((select module_version_id from fixture_cases where id = 1), tests.id('v1'),
  'a case of the module is opened under its latest published version');
select is((select module_version_id from fixture_cases where id = 2), null, 'a case of no module under none');
select is(pg_temp.reads(tests.id('firm_b'), 'atendimento.duvida', tests.id('v1'), 4), tests.id('duvida')::text,
  'the module''s work reads the text its version pins');
select is(pg_temp.reads(tests.id('firm_a'), 'atendimento.duvida', tests.id('v1'), 5), 'version_missing',
  'never in a firm without the module');

-- ---------- A new text of the module reaches the cases only by a new version ----------

insert into ai.prompt_versions (task, module_key, version, provider, model, effort, max_tokens, system_prompt,
                                output_schema, is_active)
values ('caso.documento.leitura', 'passageiro', 1, 'anthropic', 'claude-sonnet-5-5', 'medium', 1000,
        'Instruções de ensaio do módulo.', '{"type": "object"}', true);
select tests.keep('own', (select id from ai.prompt_versions
  where task = 'caso.documento.leitura' and module_key = 'passageiro' and version = 1));
select is(pg_temp.reads(tests.id('firm_b'), 'caso.documento.leitura', tests.id('v1'), 6), tests.id('general')::text,
  'a text written for the module is not in force until a version carries it');
select tests.as_operator();
select is(admin.draft_module_version('passageiro', 'O texto do módulo para a leitura'), 2, 'version 2 prepared');
select tests.sign_out();
select tests.keep('v2', (select id from ref.module_versions where module_key = 'passageiro' and version = 2));
select tests.as_operator();
select is(admin.publish_module_version(tests.id('v2')), 2, 'and published');
select tests.sign_out();
insert into fixture_cases (org_id, module_key) values (tests.id('firm_b'), 'passageiro');
select is((select module_version_id from fixture_cases where id = 3), tests.id('v2'),
  'a new case is opened under the new version');
select is(pg_temp.reads(tests.id('firm_b'), 'caso.documento.leitura', tests.id('v2'), 7), tests.id('own')::text,
  'and reads the module''s text');
select is(pg_temp.reads(tests.id('firm_b'), 'caso.documento.leitura', tests.id('v1'), 8), tests.id('general')::text,
  'a case opened under version 1 keeps reading what version 1 pinned');
select is(pg_temp.reads(tests.id('firm_b'), 'caso.documento.leitura', null, 9), tests.id('own')::text,
  'work of no case reads the latest published');

-- ---------- Withdrawn for a defect ----------

select tests.as_operator();
select throws_ok(format('select admin.withdraw_module_version(%L, %L)', tests.id('v1'), 'x'), '22023',
  'reason_invalid', 'a version is withdrawn with the reason');
select is(admin.withdraw_module_version(tests.id('v1'), 'Um defeito de ensaio'), 1, 'version 1 withdrawn');
select throws_ok(format('select admin.withdraw_module_version(%L, %L)', tests.id('v2'), 'Outro defeito'), '55000',
  'last_published', 'the last published is never withdrawn');
select is(admin.draft_module_version('passageiro', 'Um rascunho que vai embora'), 3, 'version 3 prepared');
select tests.sign_out();
select tests.keep('v3', (select id from ref.module_versions where module_key = 'passageiro' and version = 3));
select tests.as_operator();
select is(admin.discard_module_version(tests.id('v3')), 3, 'and discarded');
select throws_ok(format('select admin.discard_module_version(%L)', tests.id('v2')), '55000', 'not_a_draft',
  'a published version is never discarded');
select tests.sign_out();
select is(pg_temp.reads(tests.id('firm_b'), 'caso.documento.leitura', tests.id('v1'), 10), tests.id('own')::text,
  'a case of a withdrawn version reads the latest published');
select is(
  (select array_agg(action order by action) from (select distinct action from ops.audit_events
   where action like 'admin.module_version_%') a),
  array['admin.module_version_discarded', 'admin.module_version_drafted', 'admin.module_version_published',
        'admin.module_version_withdrawn'],
  'each act is in the trail'
);

select * from finish();
