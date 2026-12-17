-- The models of the library (docs/PLANO.md F5; parity IA-053, IA-054, IA-059), with two firms: the platform's 15 and
-- the 9 kinds of a piece are there, general first; a sócio or an advogado saves one, never the controladoria; a paper
-- names no kind of lawsuit; a piece of the process names its kind; a petition's area is the firm's and not a module's;
-- a module the firm has; a name once; one default per use, the old one on the record; at most library_max_models; the
-- library reads the firm's and the platform's general ones, a module's only when chosen and the firm has it; the text
-- on its own read; removal; nothing crosses firms.
select plan(28);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'controladoria');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person')
returning tests.keep('area', id);
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_b'), 'Trabalhista', 'person')
returning tests.keep('area_b', id);

select is((select count(*)::int from ref.piece_kinds), 9, 'the 9 kinds of a piece are there');
select is((select count(*)::int from ref.models), 15, 'the platform''s 15 models are there');
select is((select count(*)::int from ref.models where module_key is null), 3,
  'of them 3 general: the power of attorney and the two declarations');

create function pg_temp.save(p_name text, p_document text default 'peticao', p_default boolean default false,
  p_kind text default null, p_piece text default null, p_area uuid default null, p_module text default null,
  p_id uuid default null)
returns uuid language sql as $$
  select api.model_save(p_id, p_name, p_document, p_kind, p_piece, p_area, p_module, null,
    '[[JUIZO]] [[PARTES]] contra [[RE]], [COMPLETAR: os fatos].', p_default, null)
$$;
grant execute on function pg_temp.save(text, text, boolean, text, text, uuid, text, uuid) to authenticated;

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select pg_temp.save('Inicial') $$, '42501', 'not_allowed', 'the controladoria does not save one');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select tests.keep('m1', pg_temp.save('Inicial do consumidor', 'peticao', true, 'juizado', null, tests.id('area')));
select results_eq($$ select document, proceeding_kind, area_id, is_default, created_by from docs.models
                     where id = tests.id('m1') $$,
  $$ values ('peticao', 'juizado', tests.id('area'), true, tests.id('person_a')) $$,
  'a sócio saves a petition of an area, the default of its use');
select tests.keep('m2', pg_temp.save('Procuração do escritório', 'procuracao', true, 'juizado'));
select is((select proceeding_kind from docs.models where id = tests.id('m2')), null,
  'a paper a person signs names no kind of lawsuit');
select throws_ok($$ select pg_temp.save('Réplica', 'peca_processo') $$, '22023', 'model_piece',
  'a piece of the process names its kind');
select ok(pg_temp.save('Réplica', 'peca_processo', false, null, 'replica') is not null, 'and is saved with it');
select throws_ok(format('select pg_temp.save(%L, %L, false, null, null, %L)', 'Outra', 'peticao', tests.id('area_b')),
  '22023', 'model_area', 'an area of another firm is refused');
select throws_ok($$ select pg_temp.save('Do passageiro', 'peticao', false, null, null, null, 'passageiro') $$, '22023',
  'model_module', 'a module the firm does not have is refused');
select throws_ok($$ select pg_temp.save('inicial DO consumidor ') $$, '22023', 'model_name_in_use', 'a name once');

select tests.keep('m3', pg_temp.save('Inicial nova', 'peticao', true, 'juizado', null, tests.id('area')));
select results_eq($$ select id, is_default from docs.models where document = 'peticao' order by name $$,
  $$ values (tests.id('m1'), false), (tests.id('m3'), true) $$, 'one default per use: the new one takes it');
select is((select count(*)::int from ops.audit_events where action = 'docs.model_default_moved'
           and entity_id = tests.id('m1')::text), 1, 'the old one stops being it on the record');
select ok(pg_temp.save('Inicial da vara', 'peticao', true, 'comum', null, tests.id('area')) is not null,
  'another kind of lawsuit is another use');
select is((select count(*)::int from docs.models where is_default), 3, 'each use keeps its own default');
select tests.sign_out();

update ref.settings set value = '6'::jsonb where key = 'library_max_models';
select tests.sign_in(tests.id('person_a'));
select ok(pg_temp.save('Sexto') is not null, 'up to the firm''s limit');
select throws_ok($$ select pg_temp.save('Sétimo') $$, '22023', 'model_too_many', 'never beyond it');
select ok(pg_temp.save('Sexto mudado', 'peticao', false, null, null, null, null,
  (select id from docs.models where name = 'Sexto')) is not null, 'a model of the firm is changed at the limit');

select is(jsonb_array_length(api.library_models() -> 'platform'), 3, 'the library reads the platform''s 3 general');
select is(jsonb_array_length(api.library_models('passageiro') -> 'platform'), 3,
  'a module''s only when the firm has it');
select ok(api.library_model((select id from ref.models where module_key = 'passageiro' limit 1)) is null,
  'nor its text');
select is(api.library_models() -> 'modules', '[]'::jsonb, 'a firm with no module is offered none to filter by');
select tests.sign_out();
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select tests.sign_in(tests.id('person_a'));
select is(api.library_models() -> 'modules' -> 0 ->> 'key', 'passageiro', 'a firm that has a module is offered it');
select is(jsonb_array_length(api.library_models('passageiro') -> 'platform'), 15, 'and the person chose it');
select is(api.library_model(tests.id('m1')) ->> 'body', '[[JUIZO]] [[PARTES]] contra [[RE]], [COMPLETAR: os fatos].',
  'a model''s text is read on its own');
select api.model_remove(tests.id('m1'));
select is((select count(*)::int from docs.models where id = tests.id('m1')), 0, 'a model is removed, on the record');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.library_models() -> 'firm'), 0, 'another firm reads none of its models');
select is(api.library_models() -> 'modules', '[]'::jsonb, 'nor the modules of another firm');
select tests.sign_out();
