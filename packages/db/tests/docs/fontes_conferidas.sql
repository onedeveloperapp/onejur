-- The firm's verified sources and the platform's (docs/PLANO.md F5; parity IA-051, IA-054, IA-059), with two firms:
-- the platform's 23 are there; a sócio or an advogado saves one with who and when, never the controladoria; the
-- official address in https; never a second live one of a key; a retirement says why and lets the key be saved anew;
-- the library reads the firm's and the platform's general ones, a module's only when chosen and the firm has it;
-- nothing crosses firms.
select plan(14);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'controladoria');

select is((select count(*)::int from ref.legal_sources), 23, 'the platform''s 23 sources are there');
select is((select count(*)::int from ref.legal_sources where module_key is null), 13, 'of them 13 general');

create function pg_temp.save(p_key text, p_url text default 'https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm')
returns uuid language sql as $$
  select api.legal_source_save(null, p_key, 'lei', '', '8078', '14', 'art. 14 da Lei nº 8.078',
    'CDC, art. 14: responsabilidade do fornecedor de serviços', 'O fornecedor de serviços responde...', null, p_url,
    null, null)
$$;
grant execute on function pg_temp.save(text, text) to authenticated;

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select pg_temp.save('lei::8078#14') $$, '42501', 'not_allowed', 'the controladoria does not save one');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select pg_temp.save('lei::8078#14', 'http://www.planalto.gov.br/x') $$, '22023', 'source_url',
  'the official address is in https');
select tests.keep('source', pg_temp.save('lei::8078#14'));
select results_eq($$ select key, verified_by, retired_at from docs.legal_sources where id = tests.id('source') $$,
  $$ values ('lei::8078#14', tests.id('person_a'), null::timestamptz) $$, 'a sócio saves one, with who checked it');
select throws_ok($$ select pg_temp.save('lei::8078#14') $$, '22023', 'source_exists', 'never a second live one of a key');
select is((select count(*)::int from ops.audit_events where action = 'docs.legal_source_saved'), 1, 'it is recorded');

select throws_ok(format('select api.legal_source_retire(%L, %L)', tests.id('source'), 'x'), '22023', 'retire_reason',
  'a retirement says why');
select api.legal_source_retire(tests.id('source'), 'A redação mudou em 2026.');
select ok(pg_temp.save('lei::8078#14') is not null, 'once retired, the key may be saved anew');

select is((select count(*)::int from jsonb_array_elements(api.library_sources() -> 'sources') s
           where (s ->> 'platform')::boolean), 13, 'the library reads the platform''s 13 general sources');
select is((select count(*)::int from jsonb_array_elements(api.library_sources('passageiro') -> 'sources') s
           where (s ->> 'platform')::boolean), 13, 'a module''s only when the firm has it');
select is((select array_agg(s ->> 'citation') from (select s from jsonb_array_elements(api.library_sources() -> 'sources') s
            where (s ->> 'platform')::boolean and s ->> 'key' like 'lei::8078#%') x),
  array['art. 2º da Lei nº 8.078', 'art. 3º da Lei nº 8.078', 'art. 6º da Lei nº 8.078', 'art. 14 da Lei nº 8.078',
        'art. 101 da Lei nº 8.078'], 'in the order a lawyer looks one up: the articles as numbers');
select tests.sign_out();
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from jsonb_array_elements(api.library_sources('passageiro') -> 'sources') s
           where (s ->> 'platform')::boolean), 23, 'and the person chose it');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from jsonb_array_elements(api.library_sources() -> 'sources') s
           where not (s ->> 'platform')::boolean), 0, 'another firm reads none of its sources');
select tests.sign_out();

select * from finish();
