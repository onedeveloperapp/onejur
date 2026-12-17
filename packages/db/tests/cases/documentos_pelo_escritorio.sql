-- A document the case asks of its client, sent by a person of the firm who already has it (the user, 2026-12-17),
-- with two firms: reserved for a need of the firm's own case, of the purpose's type and size, at aal2 and never in a
-- support visit; finished, it is measured and checked as the client's own, on the record as the firm's with who sent
-- it; the need it answers stops waiting for the client; nothing crosses firms.
select plan(14);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(
  tests.id('area_a'), '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'), '{"full_name": "João Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('need_id', (select id from cases.needs where case_id = tests.id('case_a') and key = 'identity'));
select tests.keep('need_b', (select id from cases.needs where case_id = tests.id('case_b') and key = 'identity'));

-- ---------- Reserving ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select * from api.case_upload_reserve(%L, %L, %L, %s)',
  tests.id('need_b'), 'rg.jpg', 'image/jpeg', 1000), 'P0002', 'need_not_found', 'never for another firm''s case');
select throws_ok(format('select * from api.case_upload_reserve(%L, %L, %L, %s)',
  tests.id('need_id'), 'rg.exe', 'application/x-msdownload', 1000), '22023', 'type_not_allowed',
  'a type the purpose refuses');
select throws_ok(format('select * from api.case_upload_reserve(%L, %L, %L, %s)',
  tests.id('need_id'), 'rg.pdf', 'application/pdf', 40000000), '22023', 'too_large', 'a file too large');
select set_config('tests.r1', (select to_jsonb(r) from api.case_upload_reserve(tests.id('need_id'), 'rg.jpg',
  'image/jpeg', 1000) r)::text, false);
select tests.keep('file_1', (current_setting('tests.r1')::jsonb ->> 'file_id')::uuid);
select tests.keep('doc_1', (current_setting('tests.r1')::jsonb ->> 'document_id')::uuid);
select tests.sign_out();
select results_eq(
  $$ select f.purpose, f.state, f.uploaded_by = tests.id('person_a'), d.state, d.source, d.link_id is null,
            d.created_by = tests.id('person_a'), n.state
     from docs.files f join docs.case_documents d on d.file_id = f.id join cases.needs n on n.id = d.need_id
     where f.id = tests.id('file_1') $$,
  $$ values ('case_document', 'reserved', true, 'sending', 'firm', true, true, 'sending') $$,
  'a reserved file of the case, sent by the person of the firm, and the need waiting for it');
select ok(current_setting('tests.r1')::jsonb ->> 'path' ~ ('^org/' || tests.id('firm_a') || '/case_document/'),
  'kept under the firm''s own place');

-- ---------- Finishing ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.case_upload_finish(%L)', tests.id('file_1')), 'P0002', 'file_not_found',
  'another firm cannot finish it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.case_upload_finish(tests.id('file_1')), 'checking', 'finished, OneJur checks it');
select is(api.case_upload_finish(tests.id('file_1')), 'checking', 'a second call answers the state it has');
select results_eq(
  $$ select d.state, n.state, d.sent_at is not null from docs.case_documents d join cases.needs n on n.id = d.need_id
     where d.id = tests.id('doc_1') $$,
  $$ values ('checking', 'checking', true) $$, 'the need no longer waits for the client');
select is((select d ->> 'sent_by' from jsonb_array_elements(api.case_documents(tests.id('case_a'))) n,
                 jsonb_array_elements(n -> 'documents') d where d ->> 'id' = tests.id('doc_1')::text),
  (select display_name from core.profiles where id = tests.id('person_a')), 'the card says who of the firm sent it');
select tests.sign_out();
select results_eq(
  $$ select kind from ops.jobs where key in (tests.id('file_1')::text, tests.id('doc_1')::text) order by kind $$,
  $$ values ('docs.check_document'), ('docs.expire_reservation'), ('docs.file_measure') $$,
  'measured and checked as the client''s own');
select results_eq(
  $$ select actor_type, actor_id = tests.id('person_a'), metadata ->> 'source' from ops.audit_events
     where action = 'docs.case_document_sent' and entity_id = tests.id('doc_1')::text $$,
  $$ values ('person', true, 'firm') $$, 'on the record as the firm''s, by who sent it');

-- ---------- The guard ----------

select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok(format('select * from api.case_upload_reserve(%L, %L, %L, %s)',
  tests.id('need_id'), 'rg.jpg', 'image/jpeg', 1000), '42501', 'factor_due', 'never without the second factor');
select tests.sign_out();
select ok(
  not has_function_privilege('anon', 'api.case_upload_reserve(uuid, text, text, bigint)', 'execute')
  and has_function_privilege('authenticated', 'api.case_upload_finish(uuid)', 'execute'),
  'for a session of the firm, never for who is not signed in');

select * from finish();
