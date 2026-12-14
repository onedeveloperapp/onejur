-- The filing package and the receipt (docs/PLANO.md F6, pronto 2; parity TB-072, TB-073, TB-079, TB-022), with two
-- firms: a package asked for a checked lawsuit reads the issued petition; built, it waits for what the one rule says
-- holds it, and once nothing does it waits for the lawsuit's lawyer; a package that may be at the court is never built
-- again; the receipt's number is checked by its digits and its court, its day never ahead; the lawsuit is filed, the
-- case goes to court and the client is told; nothing crosses firms.
select plan(17);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('party_a', (select id from cases.parties where case_id = tests.id('case_a')));
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(),
        'Empresa Exemplo Ltda.')
returning tests.keep('lawsuit', id);
insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('party_a'), 'adult');
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('person_a'));
create function pg_temp.stored(p_purpose text) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
  values (v, tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/' || p_purpose || '/' || v, p_purpose, 'arquivo.pdf',
    'application/pdf', 1000, repeat('a', 64), 'stored', 2, now(), now());
  return v;
end $$;
insert into lawsuits.pieces (org_id, lawsuit_id, case_id, kind, status, version, file_id, issued_at)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'peticao', 'issued', 1, pg_temp.stored('issued'), now());

select tests.keep('package', private.package_start(tests.id('lawsuit'), true));
select is((select status from filing.packages where id = tests.id('package')), 'building', 'a package is asked');
select is((select count(*)::int from ops.jobs where kind = 'filing.build_package' and key = tests.id('package')::text), 1,
  'and built by the worker');
select results_eq($$ select t ->> 'system', jsonb_array_length(t -> 'sources'), t #>> '{sources,0,kind}'
                     from worker.package_build_target(tests.id('package')) t $$,
  $$ values ('projudi', 1, 'petition') $$, 'it reads the system and the issued petition');
select tests.keep('part', pg_temp.stored('filing_package'));
select is(worker.package_built(tests.id('package'), jsonb_build_array(jsonb_build_object('key', 'piece:x', 'kind', 'petition',
  'label', 'Petição inicial', 'name', '01-peticao-inicial.pdf', 'file_id', tests.id('part'), 'bytes', 1000)),
  '[]'::jsonb, private.lawsuit_fingerprint(tests.id('lawsuit')), null), 'built', 'built with its file');
select results_eq($$ select (f ->> 'pieceIssued')::boolean, (f ->> 'powersMissing')::int, (f ->> 'signers')::int,
                            f ->> 'builtFor' = f ->> 'lawsuitNow'
                     from worker.package_facts(tests.id('package')) f $$,
  $$ values (true, 1, 1, true) $$, 'the rule reads that the power of attorney is still unsigned');
select is(worker.package_holds_saved(tests.id('package'), array['power_missing'], 'protocolo-segura-v1'), 'held',
  'held with why');
select is((select count(*)::int from ops.attention where kind = 'filing.package_ready'), 0, 'never said ready');
select is(worker.package_holds_saved(tests.id('package'), '{}'::text[], 'protocolo-segura-v1'), 'ready',
  'with nothing holding it, ready');
select is((select for_user from ops.attention where kind = 'filing.package_ready' and subject_id = tests.id('package')::text),
  tests.id('person_a'), 'and it waits for the lawsuit''s lawyer');

insert into filing.submissions (org_id, package_id, lawsuit_id, channel, state)
values (tests.id('firm_a'), tests.id('package'), tests.id('lawsuit'), 'extension', 'unknown');
select is(private.package_start(tests.id('lawsuit'), false), tests.id('package'),
  'a package that may be at the court is never built again');
select is((select status from filing.packages where id = tests.id('package')), 'built', 'it stays as it was');

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.filing_receipt(tests.id('lawsuit'), '00000018820998090002', current_date, null, false) $$,
  '22023', 'receipt_number', 'a number with wrong check digits is refused');
select throws_ok($$ select api.filing_receipt(tests.id('lawsuit'), '00000018820998260001', current_date, null, false) $$,
  '22023', null, 'a number of another court is refused');
select throws_ok($$ select api.filing_receipt(tests.id('lawsuit'), '00000018820998090001', current_date + 1, null, false) $$,
  '22023', 'receipt_day', 'a day ahead of today is refused');
select lives_ok($$ select api.filing_receipt(tests.id('lawsuit'), '0000001-88.2099.8.09.0001', current_date, null, false) $$,
  'the receipt is kept');
select tests.sign_out();
select results_eq($$ select l.status, l.cnj, c.stage from lawsuits.lawsuits l join cases.cases c on c.id = l.case_id
                     where l.id = tests.id('lawsuit') $$,
  $$ values ('filed', '00000018820998090001', 'filed') $$, 'the lawsuit is filed and the case goes to court');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.filed'), 1,
  'the client is told');
