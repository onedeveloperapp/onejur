-- What OneJur decides alone in filing (docs/PLANO.md F6; parity TB-113), with two firms: where a firm leaves the court's
-- system to OneJur, the system it names is approved at once and recorded as its work; where a person decides, the line
-- waits with the system and the hourly check finds it as the command left it. Where a firm keeps the signature of a
-- package a person's, OneJur never signs alone: the lawyer of the lawsuit with a live cloud signature is asked, only
-- they ask it, the signature goes at once with their authorization, and a new build asks again.
select plan(18);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person'),
  (tests.id('firm_b'), 'Consumidor', 'person');
insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'court_system', 'approval'),
  (tests.id('firm_a'), 'sign_package', 'approval');
select tests.keep('colleague', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('colleague'), 'advogado');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.declare_lawyer_cpf('123.456.789-09') $$, 'the lawyer declares their CPF');
select tests.keep('connection', (api.begin_custody('cloud_signature', 'psc.birdid', 'BirdID') ->> 'connection_id')::uuid);
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "Joana Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now())
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_b'), tests.id('case_b'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now())
returning tests.keep('lawsuit_b', id);
select private.lawsuit_derive(tests.id('lawsuit_a'));
select private.lawsuit_derive(tests.id('lawsuit_b'));

-- The court's system.
select results_eq($$ select system, system_approved_at is not null, system_approved_by from lawsuits.lawsuits
                     where id = tests.id('lawsuit_b') $$,
  $$ values ('projudi'::text, true, null::uuid) $$, 'where the firm leaves it to OneJur, the system named is approved at once');
select is((select count(*)::int from ops.work_ledger w where w.org_id = tests.id('firm_b') and w.kind = 'lawsuits.system_approved'),
  1, 'as OneJur''s work');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.system_approve' and org_id = tests.id('firm_b')),
  0, 'with nothing left for a person');
select results_eq($$ select system_approved_at is null, (select a.detail ->> 'system' from ops.attention a
                     where a.kind = 'lawsuits.system_approve' and a.subject_id = tests.id('lawsuit_a')::text)
                     from lawsuits.lawsuits where id = tests.id('lawsuit_a') $$,
  $$ values (true, 'projudi'::text) $$, 'where a person decides, it waits for them with the system named');
select is(worker.attention_reconcile('lawsuits.system_approve'), 0, 'which the hourly check finds as the command left it');

-- The package's signature.
update core.connections set status = 'connected', expires_at = now() + interval '6 days' where id = tests.id('connection');
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('person_a'));
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'projudi', 'built', 'x', now() - interval '1 minute')
returning tests.keep('package', id);
insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
values (tests.keep('file', gen_random_uuid()), tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/filing_package/' || tests.id('lawsuit_a'),
        'filing_package', 'arquivo', 'application/pdf', 1000, repeat('b', 64), 'stored', 1, now(), now());
insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
values (tests.id('package'), tests.id('firm_a'), 0, 'petition', 'Petição inicial', '01-peticao-inicial.pdf', 'piece:x',
        tests.id('file'), 1000);

select is(worker.package_sign_target(tests.id('package')), null,
  'where a person decides, OneJur never signs alone, even with an authorization live');
select is(worker.package_holds_saved(tests.id('package'), array['files_to_sign'], 'protocolo-segura-v2'), 'held',
  'the package waits for its files signed');
select is((select count(*)::int from ops.jobs where kind = 'filing.sign_package' and key = tests.id('package')::text), 0,
  'and nothing is sent to the PSC');
select is((select for_user from ops.attention where kind = 'filing.sign_waits' and subject_id = tests.id('package')::text),
  tests.id('person_a'), 'the lawyer with a live signature is asked to ask it');
select is(worker.attention_reconcile('filing.sign_waits'), 0, 'which the hourly check finds as the command left it');

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.package_sign(tests.id('package')) $$, 'P0002', 'package_not_found',
  'another firm asks nothing of it');
select tests.sign_out();
select tests.sign_in(tests.id('colleague'));
select throws_ok($$ select api.package_sign(tests.id('package')) $$, '42501', 'not_signer',
  'a lawyer who does not sign the lawsuit cannot ask it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.package_sign(tests.id('package')) $$, 'the lawyer of the lawsuit asks it');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'filing.sign_package' and key = tests.id('package')::text), 1,
  'OneJur signs at once');
select is(worker.package_sign_target(tests.id('package')) ->> 'signer', tests.id('person_a')::text,
  'with the authorization of who asked');
select is((select count(*)::int from ops.attention where kind = 'filing.sign_waits'), 0, 'and nothing waits any more');

update filing.packages set built_at = now() + interval '1 second' where id = tests.id('package');
select ok(not private.package_sign_allowed(tests.id('package')), 'a package built again asks again');

select * from finish();
