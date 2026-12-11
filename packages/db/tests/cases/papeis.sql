-- The papers a client signs and what OneJur issues (docs/PLANO.md F3; parity CA-047, CA-048, CA-058, CA-059), with
-- two firms: a case's papers come due only once its client's essential documents are all accepted, one power of
-- attorney per claimant, written once; the worker reads what it fills them from, says what the record lacks and tries
-- again only once the record has it; the PDF's place is reserved and the version recorded with its public code and
-- hash; anybody checks a code and learns nothing of the content; a person retries or cancels, and a cancelled paper
-- stays cancelled; and nothing crosses firms.
select plan(37);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), null, 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);

-- ---------- Due only once the client's essential documents are accepted ----------

select is(worker.case_advance(tests.id('case_a')), 0, 'no paper while the client still owes an essential document');
update cases.needs set state = 'accepted' where case_id = tests.id('case_a') and key = 'identity';
select is(worker.case_advance(tests.id('case_a')), 0, 'nor while one of them is still owed');
update cases.needs set state = 'accepted' where case_id = tests.id('case_a');
select is(worker.case_advance(tests.id('case_a')), 1, 'once all are accepted, a power of attorney for the claimant');
select is(worker.case_advance(tests.id('case_a')), 0, 'written once');
select tests.keep('paper', (select id from docs.case_papers where case_id = tests.id('case_a')));
select results_eq(
  $$ select kind, model, state, org_id = tests.id('firm_a') from docs.case_papers where id = tests.id('paper') $$,
  $$ values ('power_of_attorney', 'procuracao-geral-v1', 'issuing', true) $$,
  'the platform''s general power of attorney, being issued, of the case''s firm');
select is((select count(*)::int from ops.jobs where kind = 'docs.papers_issue' and key = tests.id('paper')::text), 1,
  'and the worker asked to issue it');
select is(worker.case_advance(tests.id('case_b')), 0, 'the other firm''s case has nothing due');

-- ---------- What the worker issues it from ----------

select results_eq(
  $$ select t ->> 'case_number', t #>> '{grantor,name}', t #>> '{grantor,cpf}', t #> '{grantor,address}', t -> 'attorneys',
            t -> 'letterhead', t #>> '{firm,name}' = (select name from core.firms where id = tests.id('firm_a'))
     from worker.paper_target(tests.id('paper')) t $$,
  $$ values ('1', 'Maria da Silva Teste', '12345678909', 'null'::jsonb, '[]'::jsonb, 'null'::jsonb, true) $$,
  'the claimant as the record holds them, no signer yet, no letterhead: a blank sheet');
select is(worker.paper_not_issued(tests.id('paper'), array['grantor_address', 'attorneys'], null), 'incomplete',
  'what the record lacks is said');
select results_eq(
  $$ select state, missing from docs.case_papers where id = tests.id('paper') $$,
  $$ values ('incomplete', array['grantor_address', 'attorneys']) $$, 'kept with the paper');
select is(worker.paper_target(tests.id('paper')), null, 'a paper not being issued gives the worker nothing');
select is(private.paper_ready(tests.id('paper')), false, 'nothing changed, nothing to try again');
select is(worker.case_advance(tests.id('case_a')), 0, 'so the advance leaves it');
update core.people set postal_code = '74000000', street = 'Rua das Flores', address_number = '100', city = 'Goiânia',
  uf = 'GO' where id = (select person_id from cases.parties where case_id = tests.id('case_a'));
select is(private.paper_ready(tests.id('paper')), false, 'the address alone is not all it lacked');
insert into core.bar_registrations (user_id, uf, number) values (tests.id('person_a'), 'GO', '12345');
insert into core.firm_signers (org_id, user_id) values (tests.id('firm_a'), tests.id('person_a'));
select is(private.paper_ready(tests.id('paper')), true, 'with a signer with a registration, it is');
select is(worker.reconcile_case_advance(), 1, 'the hourly net asks the case''s advance');
select is(worker.case_advance(tests.id('case_a')), 1, 'which tries the paper again');
select results_eq(
  $$ select jsonb_array_length(t -> 'attorneys'), t #>> '{attorneys,0,registrations,0,number}', t #>> '{grantor,address,city}'
     from worker.paper_target(tests.id('paper')) t $$,
  $$ values (1, '12345', 'Goiânia') $$, 'now with the signer and the address');

-- ---------- Issued ----------

select throws_ok(format('select * from worker.paper_reserve(%L, %s)', tests.id('paper'), 999999999), '22023',
  'size_invalid', 'a PDF larger than the purpose takes');
select set_config('tests.place', (select to_jsonb(r) from worker.paper_reserve(tests.id('paper'), 4000) r)::text, false);
select tests.keep('file', (current_setting('tests.place')::jsonb ->> 'file_id')::uuid);
select results_eq(
  $$ select purpose, state, name, path ~ ('^org/' || tests.id('firm_a') || '/issued/') from docs.files where id = tests.id('file') $$,
  $$ values ('issued', 'reserved', 'procuracao-caso-1.pdf', true) $$, 'its place reserved under the firm''s own');
select throws_ok(format('select worker.paper_issued(%L, %L, %L, %L)', tests.id('paper'), tests.id('file'),
  'ABCDEFGHJKMN', 'Procuração · Caso 1'), '22023', 'file_not_stored', 'never recorded before its bytes are measured');
select worker.file_measured(tests.id('file'), repeat('a', 64), 4000, 'application/pdf', 1);
select is(worker.paper_issued(tests.id('paper'), tests.id('file'), 'ABCDEFGHJKMN', 'Procuração · Caso 1'), 'issued',
  'recorded once measured');
select results_eq(
  $$ select d.kind, d.version, d.code, d.sha256 = repeat('a', 64), d.state, x.state, x.document_id = d.id
     from docs.case_papers x join docs.issued_documents d on d.id = x.document_id where x.id = tests.id('paper') $$,
  $$ values ('power_of_attorney', 1, 'ABCDEFGHJKMN', true, 'issued', 'issued', true) $$,
  'the version with its code and its hash, and the paper pointing at it');
select is((select count(*)::int from ops.audit_events where action = 'docs.paper_issued' and entity_id = tests.id('paper')::text),
  1, 'in the trail');
select is(worker.paper_issued(tests.id('paper'), tests.id('file'), 'ABCDEFGHJKMN', 'x'), 'gone', 'and only once');

-- ---------- Checked by its code ----------

select results_eq(
  $$ select v ->> 'kind', (v ->> 'version')::int, v ->> 'state', v ->> 'sha256' = repeat('a', 64), v ? 'title', v ? 'firm'
     from api.verify_document('ABCDEFGHJKMN') v $$,
  $$ values ('power_of_attorney', 1, 'issued', true, false, true) $$,
  'anybody checks the code: the firm, the kind, the version, the hash, never the title');
select is(api.verify_document('ABCDEFGHJKMI'), null, 'a code that cannot be one names nothing');
select is(api.verify_document('ZZZZZZZZZZZZ'), null, 'nor one nobody issued');

-- ---------- The firm's card, a person's retry and cancel ----------

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select x ->> 'state', x #>> '{document,code}', x ->> 'person' from jsonb_array_elements(api.case_papers(tests.id('case_a'))) x $$,
  $$ values ('issued', 'ABCDEFGHJKMN', 'Maria da Silva Teste') $$, 'the card reads the paper and its code');
select throws_ok(format('select api.paper_retry(%L)', tests.id('paper')), '22023', 'paper_settled',
  'an issued paper is not issued again by a retry');
select throws_ok(format('select api.paper_cancel(%L, %L)', tests.id('paper'), ''), '22023', 'reason_required',
  'cancelling asks why');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.case_papers(tests.id('case_a')), '[]'::jsonb, 'another firm reads nothing of it');
select throws_ok(format('select api.paper_cancel(%L, %L)', tests.id('paper'), 'Não é deste escritório'), 'P0002',
  'paper_not_found', 'nor cancels it');
select is((select count(*)::int from docs.case_papers), 0, 'and its policies show it no row');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.paper_cancel(tests.id('paper'), 'A cliente vai assinar a procuração do escritório.'), 'cancelled',
  'a person cancels it, with the reason');
select tests.sign_out();
select results_eq(
  $$ select v ->> 'state', v ->> 'revoked_at' is not null from api.verify_document('ABCDEFGHJKMN') v $$,
  $$ values ('revoked', true) $$, 'its code now says the firm withdrew it');
select set_config('app.actor', '', true);
select is(worker.case_advance(tests.id('case_a')), 0, 'and it stays cancelled');

select * from finish();
