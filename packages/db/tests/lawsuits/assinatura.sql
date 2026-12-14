-- The lawyer's cloud signature and the signed package (docs/PLANO.md F6; parity TB-074 to TB-076; custody 1), with two
-- firms: a lawyer declares their CPF and starts an authorization at a PSC; the state is taken once, by the same person,
-- within its time; a package in a system that takes each file signed waits for its files signed and asks the lawyer
-- with no live authorization; the worker reads what to sign once one is live, and the signed files are kept beside
-- the package's; nothing crosses firms.
select plan(14);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.declare_lawyer_cpf('123.456.789-00') $$, '22023', 'cpf_invalid', 'a CPF that does not check is refused');
select lives_ok($$ select api.declare_lawyer_cpf('123.456.789-09') $$, 'the lawyer declares their CPF');
select tests.keep('connection', (api.begin_custody('cloud_signature', 'psc.birdid', 'BirdID') ->> 'connection_id')::uuid);
select is(api.psc_pending_save(tests.id('connection'), 'birdid', 'estado-de-teste-123', repeat('v', 43)) ->> 'cpf',
  '12345678909', 'the authorization in course is kept, with the declared CPF');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.psc_pending_take('estado-de-teste-123'), null, 'another person takes nothing of it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.psc_pending_take('estado-de-teste-123') ->> 'verifier', repeat('v', 43), 'the same person takes it');
select is(api.psc_pending_take('estado-de-teste-123'), null, 'once');
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now())
returning tests.keep('lawsuit', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'projudi', 'built', 'x', now())
returning tests.keep('package', id);
create function pg_temp.stored(p_purpose text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
  values (v, tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/' || p_purpose || '/' || v, p_purpose,
    'arquivo', case when p_purpose = 'filing_signed' then 'application/pkcs7-mime' else 'application/pdf' end, 1000,
    repeat('b', 64), 'stored', 1, now(), now());
  return v;
end $$;
insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
values (tests.id('package'), tests.id('firm_a'), 0, 'petition', 'Petição inicial', '01-peticao-inicial.pdf', 'piece:x',
        pg_temp.stored('filing_package'), 1000);

select ok(private.package_needs_signing(tests.id('package')), 'the TJGO''s Projudi takes each file signed');
select is((worker.package_facts(tests.id('package')) ->> 'filesToSign')::int, 1, 'the rule reads a file to sign');
select is(worker.package_sign_target(tests.id('package')), null, 'nobody can sign before an authorization is live');
select is(worker.package_holds_saved(tests.id('package'), array['files_to_sign'], 'protocolo-segura-v1'), 'held',
  'the package waits for its files signed');
select is((select for_user from ops.attention where kind = 'filing.cloud_signature_missing'), tests.id('person_a'),
  'and the lawyer is asked to authorize OneJur at their PSC');

update core.connections set status = 'connected', expires_at = now() + interval '6 days' where id = tests.id('connection');
select is(worker.package_sign_target(tests.id('package')) ->> 'provider', 'birdid', 'with a live authorization, the worker signs');
select is(worker.package_signed(tests.id('package'), jsonb_build_array(jsonb_build_object('position', 0,
  'file_id', pg_temp.stored('filing_signed'), 'serial', 'abc')), tests.id('person_a'), null), 'signed',
  'the signed file is kept beside the package''s');
select is((worker.package_facts(tests.id('package')) ->> 'filesToSign')::int, 0, 'nothing is left to sign');
