-- The lawyer's extension (docs/PLANO.md F6, pronto 3; parity TB-098 to TB-101), with two firms: the code that links it
-- is kept as its SHA-256 for ten minutes and taken once; the token it then holds opens only its lawyer's own batches
-- for the extension; a batch for the extension needs it linked; a screen it asks to read goes to the worker; a link
-- ended opens nothing; nothing crosses firms.
select plan(13);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into filing.firm_settings (org_id, ways, decided_by, decided_at)
values (tests.id('firm_a'), array['extension', 'hand'], tests.id('person_a'), now());
insert into filing.lawyer_ways (user_id, org_id, system_key, way)
values (tests.id('person_a'), tests.id('firm_a'), 'TJGO:projudi', 'extension');
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now())
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
select tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/filing_package/' || g, 'filing_package',
       'peticao.pdf', 'application/pdf', 100, repeat('f', 64), 'stored', 1, now(), now()
from gen_random_uuid() g returning tests.keep('file', id);
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'projudi', 'built',
        private.lawsuit_fingerprint(tests.id('lawsuit')), now(), 'protocolo-segura-v1')
returning tests.keep('pkg', id);
insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
values (tests.id('pkg'), tests.id('firm_a'), 1, 'petition', 'Petição inicial', 'peticao.pdf', 'piece:1', tests.id('file'), 100);

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.batch_approve('TJGO', 'projudi', array[tests.id('pkg')]) $$, '22023',
  'extension_not_linked', 'a batch for the extension needs it linked');
select lives_ok($$ select api.extension_link_begin(repeat('a', 64)) $$, 'the lawyer asks the code');
select tests.sign_out();
select is(api.extension_link_take(repeat('b', 64), repeat('c', 64), 'Chrome', '0.7.0'), null,
  'a code that is not one links nothing');
select is(api.extension_link_take(repeat('a', 64), repeat('c', 64), 'Chrome', '0.7.0') ->> 'firm' is not null, true,
  'the code typed links the extension');
select is(api.extension_link_take(repeat('a', 64), repeat('d', 64), 'Chrome', '0.7.0'), null, 'once');
select is((select code_hash from filing.extension_links where token_hash = repeat('c', 64)), null,
  'and the code is forgotten');

select tests.sign_in(tests.id('person_a'));
select tests.keep('batch', api.batch_approve('TJGO', 'projudi', array[tests.id('pkg')]));
select tests.sign_out();
select is(jsonb_array_length(api.extension_call(repeat('c', 64), '0.7.0', 'situation', '{}'::jsonb) -> 'batches'), 1,
  'the extension sees its lawyer''s batch');
select is(api.extension_call(repeat('e', 64), '0.7.0', 'situation', '{}'::jsonb) ->> 'error', 'invalid_token',
  'a token that is not one sees nothing');
select is((api.extension_call(repeat('c', 64), '0.7.0', 'start', jsonb_build_object('batch', tests.id('batch')))
           ->> 'claim')::int, 1, 'and takes it under a number');
select tests.keep('sub', ((api.extension_call(repeat('c', 64), '0.7.0', 'next',
  jsonb_build_object('batch', tests.id('batch'), 'claim', 1)) -> 'next') ->> 'id')::uuid);
select ok((api.extension_call(repeat('c', 64), '0.7.0', 'plan_ask', jsonb_build_object('submission', tests.id('sub'),
  'claim', 1, 'screen', '[{"title": "Tela"}]'::jsonb)) ->> 'plan_id') is not null, 'a screen asked is read');
select is((select count(*)::int from ops.jobs where kind = 'filing.screen_plan'), 1, 'by the worker');

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.extension_link_end((select id from filing.extension_links limit 1)) $$, '42501',
  'permission denied for table extension_links', 'another firm ends nothing');
select tests.sign_out();
update filing.extension_links set ended_at = now(), end_reason = 'by_lawyer' where token_hash = repeat('c', 64);
select is(api.extension_call(repeat('c', 64), '0.7.0', 'situation', '{}'::jsonb) ->> 'error', 'invalid_token',
  'a link ended opens nothing');

select * from finish();
