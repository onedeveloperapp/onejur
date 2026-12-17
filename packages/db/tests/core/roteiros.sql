-- The scripts of the firm's own areas (docs/PLANO.md F1; parity ID-036), with two firms: OneJur asks the first script
-- of each own area itself once the profile is approved, and of an area added later, never of a module's; the worker's
-- target and what came of a writing (the rules for everybody and the shape refuse a script, a good one becomes the
-- draft, OneJur's work recorded); who manages the firm asks again, corrects, publishes, withdraws with a reason and
-- copies, nobody else; a published version never changes; the setup's step and its line; the job's net; and nothing
-- across firms.
select plan(77);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select set_config('tests.script', $json${
  "tipos": [{"chave": "cobranca_indevida", "nome": "Cobrança indevida",
             "documentos": [{"chave": "documento_foto", "nome": "Documento com foto", "tipo": "identity", "por": "pessoa",
                             "essencial": true}],
             "pecas": ["Petição inicial"]}],
  "perguntas": [{"chave": "contratou", "texto": "Você contratou o serviço que está sendo cobrado?", "tipos": [],
                 "opcoes": [{"chave": "nao", "texto": "Não", "criterio": "segue"},
                            {"chave": "sim", "texto": "Sim", "criterio": "nao_atendemos"}]}],
  "etapas": [{"chave": "conciliacao", "nome": "Audiência de conciliação", "fase": "processo"}],
  "tarefas": [], "honorarios": "", "duvidas": "",
  "recusa": "Agradecemos o contato. Este caso não é dos que o escritório atende.",
  "tribunais": [{"tribunal": "TJGO", "sistema": "Projudi"}], "sensiveis": []
}$json$, false);

-- The firm says how it works, with an area OneJur knows and one it names: no script before the profile.
select tests.sign_in(tests.id('person_a'));
select api.save_operation('{"states": ["GO"], "channels": ["indicacao"], "hours_from": "08:00", "hours_to": "18:00"}'::jsonb,
  '[{"law_area": "consumidor"}, {"name": "Direito Digital"}]'::jsonb);
select results_eq(
  $$ select name, covers is not null, manages, draft is null and published is null and writing is null
     from api.area_scripts_view() $$,
  $$ values ('Consumidor', true, true, true), ('Direito Digital', false, true, true) $$,
  'the step reads both own areas, with what the known one covers, and nothing written before the profile'
);
select is((select scripts_state from api.setup_view()), 'waits_profile', 'the setup says the scripts wait for the profile');
select tests.sign_out();
select tests.keep('area_consumo', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'consumidor'));
select tests.keep('area_digital', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Direito Digital'));
select is((select count(*)::int from core.area_script_writings where org_id = tests.id('firm_a')), 0,
  'no script is asked before the profile is approved');
select ok(not exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'roteiros'),
  'and the step is owed');

-- A module's area is never an own area.
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'passageiro', 'Direito do Passageiro', 'module');
select tests.keep('area_modulo', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro'));
select ok(not private.own_area(tests.id('firm_a'), tests.id('area_modulo')), 'a module''s area is not the firm''s own');
select ok(private.own_area(tests.id('firm_a'), tests.id('area_consumo')), 'a known area with no module is');
select ok(not private.own_area(tests.id('firm_b'), tests.id('area_consumo')), 'and only of its firm');

-- The profile approved, OneJur asks the first script of each own area, never of the module's.
select worker.personality_done(tests.id('firm_a'), null, true, null,
  '{"tratamento": "senhor", "tom": "formal", "tamanho": "curtas"}'::jsonb, '[{"situacao": "a", "mensagem": "b"}]'::jsonb, false);
select tests.keep('profile_a', (select id from core.firm_personalities where org_id = tests.id('firm_a') and status = 'draft'));
select tests.sign_in(tests.id('person_a'));
select api.approve_personality(tests.id('profile_a'));
select tests.sign_out();
select results_eq(
  $$ select area_id, status, asked_by from core.area_script_writings where org_id = tests.id('firm_a') order by asked_at, area_id $$,
  $$ select a.id, 'waiting'::text, tests.id('person_a') from core.firm_areas a
     where a.id in (tests.id('area_consumo'), tests.id('area_digital')) order by a.created_at, a.id $$,
  'approving the profile asks the first script of each own area'
);
select is(
  (select count(*)::int from ops.jobs where kind = 'core.area_script'
     and key in (tests.id('area_consumo')::text, tests.id('area_digital')::text)), 2,
  'and enqueues each writing, keyed by the area'
);
select ok(not exists (select 1 from core.area_script_writings where area_id = tests.id('area_modulo')),
  'never the module''s area');
-- The setup answered, the step's line waits unseen while OneJur writes.
update core.firms set setup_answered_at = now() where id = tests.id('firm_a');
select private.setup_refresh(tests.id('firm_a'));
select is(
  (select shows_from from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_area_scripts'),
  'infinity'::timestamptz, 'the step''s line waits unseen while OneJur writes'
);
select tests.sign_in(tests.id('person_a'));
select is((select treatment from api.area_scripts_view() limit 1), 'senhor', 'the step reads the profile''s treatment');
select is((select writing ->> 'status' from api.area_scripts_view() where area_id = tests.id('area_consumo')), 'waiting',
  'and that OneJur writes');
select is((select scripts_state from api.setup_view()), 'writing', 'and the setup says OneJur writes them');
select tests.sign_out();

-- The worker's target: the area, the firm and its profile, never another firm's.
select is(worker.area_script_target(tests.id('area_consumo')) #>> '{area,nome}', 'Consumidor', 'the area''s name');
select ok(worker.area_script_target(tests.id('area_consumo')) #>> '{area,cobre}' like 'bancos%', 'what it covers');
select is(worker.area_script_target(tests.id('area_digital')) #>> '{area,cobre}', null, 'a named area covers nothing known');
select is(worker.area_script_target(tests.id('area_consumo')) #>> '{firm,nome}', 'Escritório de Teste A', 'the firm''s name');
select is(worker.area_script_target(tests.id('area_consumo')) #>> '{firm,horario_de}', '08:00', 'its hours');
select is(worker.area_script_target(tests.id('area_consumo')) #>> '{profile,tratamento}', 'senhor', 'its approved profile');
select ok(worker.area_script_target(tests.id('area_consumo')) -> 'current' = 'null'::jsonb, 'no script before it');
select is(worker.area_script_target(tests.id('area_modulo')), null, 'the module''s area owes no writing');

-- The rules for everybody, and the shape.
select is(private.area_script_problem(current_setting('tests.script')::jsonb), null, 'a script within the rules passes');
select is(private.area_script_problem(jsonb_set(current_setting('tests.script')::jsonb, '{recusa}', '"Obrigado!"')),
  'copy_rules', 'an exclamation mark is refused');
select is(private.area_script_problem(jsonb_set(current_setting('tests.script')::jsonb, '{recusa}',
  '"Garantimos a indenização"')), 'promise', 'a promise');
select is(private.area_script_problem(jsonb_set(current_setting('tests.script')::jsonb, '{duvidas}',
  to_jsonb('É causa ganha?' || chr(10) || 'Não é possível dizer que nenhuma causa é ganha, a decisão é do Judiciário.'))),
  null, 'a doubt the answer quotes, and a promise it denies, promise nothing');
select is(private.area_script_problem(jsonb_set(current_setting('tests.script')::jsonb, '{honorarios}',
  '"Sem entrada, 30% do que o cliente receber. Você vai receber o contrato para assinar."')), null,
  'a fee and a link to receive are no promise');
select is(private.area_script_problem(jsonb_set(current_setting('tests.script')::jsonb, '{tipos}', '[]')), 'shape',
  'a script with no kind of case');
select is(private.area_script_problem(jsonb_set(current_setting('tests.script')::jsonb, '{perguntas,0,tipos}',
  '["outro_tipo"]')), 'shape', 'a question of a kind the script does not have');

-- A script the rules refuse fails the writing with why, and the step's line shows.
select is(worker.area_script_done(tests.id('area_digital'), null, true, null,
  jsonb_set(current_setting('tests.script')::jsonb, '{recusa}', '"Obrigado!"')), 'copy_rules',
  'a script with an exclamation mark is refused');
select is((select status || ':' || code from core.area_script_writings where area_id = tests.id('area_digital')),
  'failed:copy_rules', 'the writing failed with why');
select ok(
  (select shows_from < 'infinity' from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_area_scripts'),
  'a failed writing shows the line, for the person to ask again'
);
select is(worker.area_script_done(tests.id('area_digital'), null, true, null, '{}'::jsonb), 'not_waiting',
  'a writing that does not wait takes nothing');

-- A good script becomes the draft.
select is(worker.area_script_done(tests.id('area_consumo'), null, true, null, current_setting('tests.script')::jsonb),
  'drafted', 'a script within the rules is drafted');
select results_eq(
  $$ select version, status from core.area_scripts where area_id = tests.id('area_consumo') $$,
  $$ values (1, 'draft') $$,
  'the first version, a draft'
);
select tests.keep('draft_1', (select id from core.area_scripts where area_id = tests.id('area_consumo')));
select ok(not exists (select 1 from core.area_script_writings where area_id = tests.id('area_consumo')), 'the writing is gone');
select is(
  (select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and kind = 'core.area_script_written'), 1,
  'OneJur''s work is recorded'
);

-- Who manages the firm asks again, with a change; nobody else.
select tests.sign_in(tests.id('person_a'));
select is(api.ask_area_script(tests.id('area_digital'), '  Inclua   vazamento de dados '), 'asked', 'the owner asks again');
select is((select writing ->> 'status' from api.area_scripts_view() where area_id = tests.id('area_digital')), 'waiting',
  'the writing waits again');
select throws_ok(format('select api.ask_area_script(%L, %L)', tests.id('area_digital'), 'x'), '22023', 'change_invalid',
  'a change of one letter is refused');
select throws_ok(format('select api.ask_area_script(%L, null)', tests.id('area_modulo')), 'P0002', 'area_not_found',
  'the module''s area has no script of the firm');
select tests.sign_out();
select is(worker.area_script_target(tests.id('area_digital')) ->> 'change', 'Inclua vazamento de dados',
  'the target carries the words');
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.area_scripts_view()), 0, 'B reads nothing of A''s areas');
select is((select scripts_state from api.setup_view()), 'waits_profile', 'nor its scripts'' state');
select throws_ok(format('select api.ask_area_script(%L, null)', tests.id('area_consumo')), 'P0002', 'area_not_found',
  'B cannot ask a script of A''s area');
select throws_ok(format('select api.publish_area_script(%L)', tests.id('draft_1')), 'P0002', 'script_not_found',
  'nor publish A''s draft');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is((select scripts_state from api.setup_view()), 'draft', 'the setup says a draft waits to be checked');
select ok((select draft is not null and not manages from api.area_scripts_view() where area_id = tests.id('area_consumo')),
  'a lawyer of A reads the draft');
select throws_ok(format('select api.publish_area_script(%L)', tests.id('draft_1')), '42501', 'not_allowed',
  'and cannot publish it');
select tests.sign_out();

-- The owner corrects the draft within the rules, and publishes it.
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.save_area_script(%L, %L::jsonb)', tests.id('draft_1'),
  jsonb_set(current_setting('tests.script')::jsonb, '{tipos}', '[]')), '22023', 'script_shape',
  'a correction out of shape is refused');
select is(api.save_area_script(tests.id('draft_1'),
  jsonb_set(current_setting('tests.script')::jsonb, '{honorarios}', '"Os honorários são combinados no contrato."')),
  'saved', 'a correction within the rules is saved');
select is(api.publish_area_script(tests.id('draft_1')), 'published', 'the owner publishes it');
select tests.sign_out();
select results_eq(
  $$ select status, published_by, script ->> 'honorarios' from core.area_scripts where id = tests.id('draft_1') $$,
  $$ values ('published', tests.id('person_a'), 'Os honorários são combinados no contrato.') $$,
  'the script is in force, with the correction and who published it'
);
select ok(not exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'roteiros'),
  'the step stays owed while another own area has no script');

-- A published version never changes.
select throws_ok(format('update core.area_scripts set script = %L::jsonb where id = %L',
  current_setting('tests.script'), tests.id('draft_1')), '55000', 'version_released', 'a published script is not edited');
select throws_ok(format('delete from core.area_scripts where id = %L', tests.id('draft_1')), '55000', 'version_released',
  'nor deleted');

-- The other area's script, written and published: the step is done and its line gone.
select worker.area_script_done(tests.id('area_digital'), null, true, null, current_setting('tests.script')::jsonb);
select is((select requested_change from core.area_scripts where area_id = tests.id('area_digital')),
  'Inclua vazamento de dados', 'the draft keeps the words that asked for it');
select tests.keep('draft_digital', (select id from core.area_scripts where area_id = tests.id('area_digital')));
select tests.sign_in(tests.id('person_a'));
select api.publish_area_script(tests.id('draft_digital'));
select tests.sign_out();
select ok(exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'roteiros'),
  'every own area with a script in force: the step is done');
select tests.sign_in(tests.id('person_a'));
select is((select scripts_state from api.setup_view()), 'published', 'and the setup says every script is in force');
select tests.sign_out();
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_area_scripts'), 0,
  'and the line is gone'
);

-- Copied to correct, withdrawn with a reason.
select tests.sign_in(tests.id('person_a'));
select tests.keep('copy_1', api.copy_area_script(tests.id('draft_1')));
select is(api.copy_area_script(tests.id('draft_1')), tests.id('copy_1'), 'copying again opens the same draft');
select tests.sign_out();
select is((select version || ':' || status from core.area_scripts where id = tests.id('copy_1')), '2:draft',
  'copying the script in force makes the next version a draft');
select ok(exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'roteiros'),
  'the step stays done while the copy waits');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.withdraw_area_script(%L, %L)', tests.id('copy_1'), 'Errado'), '55000',
  'not_published', 'a draft is not withdrawn');
select throws_ok(format('select api.withdraw_area_script(%L, %L)', tests.id('draft_1'), 'x'), '22023', 'reason_invalid',
  'a withdrawal needs its reason');
select is(api.withdraw_area_script(tests.id('draft_1'), 'A pergunta da triagem ficou errada'), 'withdrawn',
  'the owner withdraws the script in force, with why');
select is((select published from api.area_scripts_view() where area_id = tests.id('area_consumo')), null,
  'the area has no script in force');
select is((select scripts_state from api.setup_view()), 'draft', 'the copy still waits to be checked');
select tests.sign_out();
select ok(not exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'roteiros'),
  'the step is owed again');

-- Never in a support visit.
select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok(format('select api.ask_area_script(%L, null)', tests.id('area_consumo')), '42501', 'in_visit',
  'a visit cannot ask a script');
select set_config('app.visit', 'off', true);
select tests.sign_out();

-- The job's net: a writing with no job is enqueued, one lost for an hour fails, one of an area taken out is dropped.
select tests.sign_in(tests.id('person_a'));
select api.ask_area_script(tests.id('area_consumo'), null);
select tests.sign_out();
delete from ops.jobs where kind = 'core.area_script';
select is(worker.reconcile_area_scripts(), 1, 'the net enqueues a writing that has no job');
delete from ops.jobs where kind = 'core.area_script';
update core.area_script_writings set asked_at = now() - interval '2 hours' where area_id = tests.id('area_consumo');
select is(worker.reconcile_area_scripts(), 0, 'a writing lost for an hour is not enqueued');
select is((select status || ':' || code from core.area_script_writings where area_id = tests.id('area_consumo')),
  'failed:lost', 'it fails as lost, for the person to ask again');
select tests.sign_in(tests.id('person_a'));
select api.ask_area_script(tests.id('area_consumo'), null);
select api.save_operation('{"states": ["GO"], "channels": ["indicacao"]}'::jsonb, '[{"name": "Direito Digital"}]'::jsonb);
select tests.sign_out();
select ok(not exists (select 1 from core.area_script_writings where area_id = tests.id('area_consumo')),
  'taking the area out drops the writing owed it');

-- An area added after the profile gets its first script.
select tests.sign_in(tests.id('person_a'));
select api.save_operation('{"states": ["GO"], "channels": ["indicacao"]}'::jsonb,
  '[{"name": "Direito Digital"}, {"law_area": "familia"}]'::jsonb);
select tests.sign_out();
select is(
  (select w.status from core.area_script_writings w join core.firm_areas a on a.id = w.area_id
   where a.org_id = tests.id('firm_a') and a.law_area = 'familia' and a.removed_at is null), 'waiting',
  'an area added once the profile is approved gets its first script'
);

-- B was never touched.
select is((select count(*)::int from core.area_scripts where org_id = tests.id('firm_b')), 0, 'B has no script');
select is((select count(*)::int from core.area_script_writings where org_id = tests.id('firm_b')), 0, 'and owes none');

select * from finish();
