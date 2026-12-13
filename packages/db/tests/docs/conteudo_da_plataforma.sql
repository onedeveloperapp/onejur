-- The platform's content in the operator's console (docs/PLANO.md F5; parity IA-054): only the operator at aal2 reads
-- and writes it; a general model changes where it is; a module's change is a new model in its place, the old one
-- retired, so a published version keeps naming its text; one default per use; a retired model is no longer read by a
-- firm; a source is saved by its key and retired saying why.
select plan(11);

select tests.two_firms();
select tests.operator();
select tests.keep('general', (select id from ref.models where name = 'Procuração geral'));
select tests.keep('replica', (select id from ref.models where piece_kind = 'replica'));

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.platform_content() $$, '42501', null, 'a person of a firm reads nothing of it');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.retire_platform_model(gen_random_uuid()) $$, '42501', 'not_operator',
  'nor an operator without the second factor');
select tests.sign_out();

select tests.as_operator();
select is(jsonb_array_length(admin.platform_content() -> 'models'), 15, 'the operator reads the 15 models');
select is(admin.save_platform_model(tests.id('general'), 'Procuração geral', 'procuracao', null, null, null,
  'PROCURAÇÃO' || chr(10) || chr(10) || 'OUTORGANTE: [[OUTORGANTE]]. Revista pelo curador.', null, true, false),
  tests.id('general'), 'a general model changes where it is');
select isnt(admin.save_platform_model(tests.id('replica'), 'Réplica', 'peca_processo', null,
  'replica', 'passageiro', '[[JUIZO]] RÉPLICA À CONTESTAÇÃO [COMPLETAR: a resposta]', 'A réplica.', true, true),
  tests.id('replica'), 'a module''s change is a new model');
select is(admin.save_platform_source('sumula:STJ:387', 'sumula', 'STJ', '387', null, 'Súmula 387 do STJ',
  'Súmula 387 do STJ: dano estético e dano moral', null, null, 'https://www.stj.jus.br/sumulas', null, null, null),
  'sumula:STJ:387', 'a source is saved by its key');
select admin.retire_platform_source('sumula:STJ:387', 'Revista pelo curador.');
select tests.sign_out();

select results_eq($$ select provisional, retired_at from ref.models where id = tests.id('general') $$,
  $$ values (false, null::timestamptz) $$, 'no longer provisional once the curator reviewed it');
select ok((select retired_at is not null and not is_default from ref.models where id = tests.id('replica')),
  'the module''s old one retired in its place');
select is((select count(*)::int from ref.models where piece_kind = 'replica' and is_default and retired_at is null), 1,
  'one default per use');
select is((select retired_reason from ref.legal_sources where key = 'sumula:STJ:387'), 'Revista pelo curador.',
  'a source retired saying why');

select tests.as_operator();
select admin.retire_platform_model(tests.id('general'));
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from jsonb_array_elements(api.library_models() -> 'platform') m
           where m ->> 'name' = 'Procuração geral'), 0, 'a retired model is no longer read by a firm');
select tests.sign_out();
