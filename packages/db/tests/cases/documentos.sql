-- What a case asks of its client and the documents that answer it (docs/PLANO.md F3; parity CA-036, CA-037, CA-040,
-- CA-071), with two firms: a case opens asking its claimant's identity and proof of address, or what the area's script
-- asks for the kind of case; the client sends a document by the link (reserved, finished, measured, checked), OneJur's
-- check decides alone or leaves it to a person, a person decides with a reason the client reads, an accepted document
-- fills what the person's record lacks, the client says they do not have one that is not essential, the link takes a
-- limited number of files, a reservation that expires gives the need back, an approval decided elsewhere reaches the
-- document, and nothing crosses firms.
select plan(52);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), null, 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(
  tests.id('area_a'), '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select set_config('tests.made', api.client_link_make(tests.id('case_a'))::text, false);
select tests.sign_out();
select set_config('tests.token', current_setting('tests.made')::jsonb ->> 'token', false);
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'), '{"full_name": "João Teste"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('need_id', (select id from cases.needs where case_id = tests.id('case_a') and key = 'identity'));
select tests.keep('need_addr', (select id from cases.needs where case_id = tests.id('case_a') and key = 'address_proof'));
select tests.keep('need_b', (select id from cases.needs where case_id = tests.id('case_b') and key = 'identity'));

-- ---------- What a case asks ----------

select results_eq(
  $$ select key, kind, essential, state, party_id is not null from cases.needs where case_id = tests.id('case_a') order by key $$,
  $$ values ('address_proof', 'address_proof', true, 'owed', true), ('identity', 'identity', true, 'owed', true) $$,
  'a case opened with no kind asks its claimant''s identity and proof of address');
insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
values (tests.id('firm_b'), tests.id('area_b'), 1, 'published',
  '{"tipos": [{"chave": "divorcio", "nome": "Divórcio", "pecas": [], "documentos": [
     {"chave": "identity", "nome": "Documento de identidade", "tipo": "identity", "por": "pessoa", "essencial": true},
     {"chave": "certidao_casamento", "nome": "Certidão de casamento", "tipo": "other", "por": "caso", "essencial": true},
     {"chave": "fotos", "nome": "Fotos da família", "tipo": "evidence", "por": "caso", "essencial": false}]}]}'::jsonb, now());
update cases.cases set case_type = 'divorcio',
  area_script_id = (select id from core.area_scripts where area_id = tests.id('area_b'))
where id = tests.id('case_b');
select is(private.case_needs_write(tests.id('case_b')), 2, 'a kind of the area''s script adds what it asks and is missing');
select is(private.case_needs_write(tests.id('case_b')), 0, 'and writing again adds nothing');
select results_eq(
  $$ select key, essential, party_id is null from cases.needs where case_id = tests.id('case_b') order by key $$,
  $$ values ('address_proof', true, false), ('certidao_casamento', true, true), ('fotos', false, true), ('identity', true, false) $$,
  'of the person or of the case, essential or not, keeping what was there');

-- ---------- The link shows them ----------

select is(jsonb_array_length(api.link_view(current_setting('tests.token'), true) -> 'needs'), 2, 'the link lists what it asks');
select is((api.link_view(current_setting('tests.token'), false) ->> 'files_left')::int, 60, 'and how many files it still takes');

-- ---------- Reserving ----------

select throws_ok(format('select * from api.link_upload_reserve(%L, %L, %L, %L, %s)', 'nada-por-aqui-0000000000',
  tests.id('need_id'), 'rg.jpg', 'image/jpeg', 1000), '42501', 'link_closed', 'a token that opens nothing reserves nothing');
select throws_ok(format('select * from api.link_upload_reserve(%L, %L, %L, %L, %s)', current_setting('tests.token'),
  tests.id('need_b'), 'rg.jpg', 'image/jpeg', 1000), 'P0002', 'need_not_found', 'nor for another firm''s case');
select throws_ok(format('select * from api.link_upload_reserve(%L, %L, %L, %L, %s)', current_setting('tests.token'),
  tests.id('need_id'), 'rg.exe', 'application/x-msdownload', 1000), '22023', 'type_not_allowed', 'a type the purpose refuses');
select throws_ok(format('select * from api.link_upload_reserve(%L, %L, %L, %L, %s)', current_setting('tests.token'),
  tests.id('need_id'), 'rg.pdf', 'application/pdf', 40000000), '22023', 'too_large', 'a file too large');
select set_config('tests.r1', (select to_jsonb(r) from api.link_upload_reserve(current_setting('tests.token'),
  tests.id('need_id'), 'rg.jpg', 'image/jpeg', 1000) r)::text, false);
select tests.keep('file_1', (current_setting('tests.r1')::jsonb ->> 'file_id')::uuid);
select tests.keep('doc_1', (current_setting('tests.r1')::jsonb ->> 'document_id')::uuid);
select results_eq(
  $$ select f.purpose, f.state, f.uploaded_by is null, d.state, d.source, n.state
     from docs.files f join docs.case_documents d on d.file_id = f.id join cases.needs n on n.id = d.need_id
     where f.id = tests.id('file_1') $$,
  $$ values ('case_document', 'reserved', true, 'sending', 'client', 'sending') $$,
  'a reserved file of the case, sent by the client, and the need waiting for it');
select ok(current_setting('tests.r1')::jsonb ->> 'path' ~ ('^org/' || tests.id('firm_a') || '/case_document/'),
  'kept under the firm''s own place');

-- ---------- Finishing ----------

select is(api.link_upload_finish(current_setting('tests.token'), tests.id('file_1')), 'checking', 'the bytes arrived');
select is(api.link_upload_finish(current_setting('tests.token'), tests.id('file_1')), 'checking', 'a second call changes nothing');
select is((select state from cases.needs where id = tests.id('need_id')), 'checking', 'OneJur checks it');
select results_eq(
  $$ select kind from ops.jobs where key in (tests.id('file_1')::text, tests.id('doc_1')::text) and state = 'queued' order by kind $$,
  $$ values ('docs.check_document'), ('docs.expire_reservation'), ('docs.file_measure') $$,
  'measured and checked by the worker, the reservation''s end still due');
select results_eq(
  $$ select actor_type from ops.audit_events where action = 'docs.case_document_sent' $$,
  $$ values ('client') $$, 'on the record as the client''s');
select is((select count(*)::int from ops.entity_events where entity_id = tests.id('case_a')::text and kind = 'case.document_sent'),
  1, 'and on the case''s timeline');
select is(worker.case_document_target(tests.id('doc_1')) ->> 'person_name', 'Maria da Silva Teste', 'the check reads whose it is');
select is((worker.case_document_target(tests.id('doc_1')) ->> 'address_months')::int, 3, 'and the months a bill may be');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,needs,checking}', '1', 'the case''s facts count it');

-- ---------- OneJur decides alone ----------

select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.file_measured(tests.id('file_1'), repeat('a', 64), 900, 'image/jpeg', null), 'stored', 'measured');
select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.case_document_checked(tests.id('doc_1'), 'decided', null, null, null,
  '{"suggestion": "accept", "reason": "", "identified": "RG", "name_matches": "sim",
    "read": {"cpf": "52998224725", "birth_date": "1980-05-02", "nationality": "brasileira"}}'::jsonb),
  'accepted', 'OneJur accepts where the firm lets it');
select results_eq(
  $$ select d.state, d.decided_how, d.identified, n.state from docs.case_documents d join cases.needs n on n.id = d.need_id
     where d.id = tests.id('doc_1') $$,
  $$ values ('accepted', 'onejur', 'RG', 'accepted') $$, 'the document and its need');
select results_eq(
  $$ select p.cpf, p.birth_date::text, p.nationality, p.read ->> 'birth_date' is not null
     from cases.parties x join core.people p on p.id = x.person_id where x.case_id = tests.id('case_a') $$,
  $$ values ('12345678909', '1980-05-02', 'brasileira', true) $$,
  'what the record lacked is filled and marked, the CPF it had is kept');
select results_eq(
  $$ select actor_type from ops.audit_events where action = 'docs.case_document_decided' $$,
  $$ values ('ai') $$, 'on the record as OneJur''s');
select throws_ok(format('select * from api.link_upload_reserve(%L, %L, %L, %L, %s)', current_setting('tests.token'),
  tests.id('need_id'), 'rg2.jpg', 'image/jpeg', 1000), '22023', 'need_done', 'an accepted need takes no more files');

-- ---------- A person decides ----------

select tests.keep('doc_2', (select document_id from api.link_upload_reserve(current_setting('tests.token'),
  tests.id('need_addr'), 'conta.pdf', 'application/pdf', 2000)));
select api.link_upload_finish(current_setting('tests.token'), (select file_id from docs.case_documents where id = tests.id('doc_2')));
select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.case_document_checked(tests.id('doc_2'), 'held', null, null, null,
  '{"suggestion": "accept", "reason": "", "hold": "address_other_name", "name_matches": "nao", "read": {}}'::jsonb),
  'to_decide', 'a bill in another''s name waits for a person');
select results_eq(
  $$ select d.hold, n.state from docs.case_documents d join cases.needs n on n.id = d.need_id where d.id = tests.id('doc_2') $$,
  $$ values ('address_other_name', 'to_decide') $$, 'with why');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,needs,to_decide}', '1', 'the case counts it as the firm''s');
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.case_document_decide(%L, true, null)', tests.id('doc_2')), 'P0002', 'document_not_found',
  'another firm decides nothing');
select is(jsonb_array_length(api.case_documents(tests.id('case_a'))), 0, 'nor reads another firm''s documents');
select is((select count(*)::int from docs.case_documents), 0, 'not even under its policies');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.case_documents(tests.id('case_a'))), 2, 'the firm reads what its case asks');
select throws_ok(format('select api.case_document_decide(%L, false, %L)', tests.id('doc_2'), ''), '22023', 'reason_required',
  'refusing asks the reason the client reads');
select is(api.case_document_decide(tests.id('doc_2'), false, 'A conta está em nome de outra pessoa. Envie uma no seu nome.'),
  'refused', 'a person refuses');
select tests.sign_out();
select results_eq(
  $$ select d.decided_how, d.decided_by = tests.id('person_a'), n.state, n.reason
     from docs.case_documents d join cases.needs n on n.id = d.need_id where d.id = tests.id('doc_2') $$,
  $$ values ('person', true, 'refused', 'A conta está em nome de outra pessoa. Envie uma no seu nome.') $$,
  'decided by the person, the reason on the need');
select is((select n ->> 'reason' from jsonb_array_elements(api.link_view(current_setting('tests.token'), false) -> 'needs') n
           where n ->> 'key' = 'address_proof'), 'A conta está em nome de outra pessoa. Envie uma no seu nome.',
  'the client reads why');

-- ---------- Sent again; a check that failed ----------

select tests.keep('doc_3', (select document_id from api.link_upload_reserve(current_setting('tests.token'),
  tests.id('need_addr'), 'conta2.pdf', 'application/pdf', 2000)));
select api.link_upload_finish(current_setting('tests.token'), (select file_id from docs.case_documents where id = tests.id('doc_3')));
select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.case_document_checked(tests.id('doc_3'), 'failed', null, null, 'provider_unavailable', null), 'failed',
  'a check that could not be done');
select is((select state from cases.needs where id = tests.id('need_addr')), 'to_decide',
  'leaves the need with a person, never refused');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,needs,failed}', '1', 'and the case asks a person');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,needs,to_decide}', '0', 'counted once, as failed');

-- ---------- An approval decided where the AI's answers are ----------

insert into ai.runs (id, org_id, task, version_id, lane, input_hash, status, output, finished_at)
values ('00000000-0000-4000-8000-0000000000d1', tests.id('firm_a'), 'caso.documento.conferencia',
  'af3995f8-d43b-415f-9b64-d5de5a72d7ea', 'ai-interactive', repeat('b', 64), 'succeeded',
  '{"decisao": "aceitar", "motivo": ""}'::jsonb, now());
insert into ai.approvals (id, org_id, run_id, task, approver_functions)
values ('00000000-0000-4000-8000-0000000000a1', tests.id('firm_a'), '00000000-0000-4000-8000-0000000000d1',
  'caso.documento.conferencia', array['socio', 'advogado']::core.firm_function[]);
update docs.case_documents set state = 'to_decide', failed_code = null, suggestion = 'accept',
  approval_id = '00000000-0000-4000-8000-0000000000a1', run_id = '00000000-0000-4000-8000-0000000000d1'
where id = tests.id('doc_3');
select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.case_document_decided('00000000-0000-4000-8000-0000000000a1'), 'waits', 'a pending approval acts on nothing');
select tests.sign_in(tests.id('person_a'));
select is(api.case_document_decide(tests.id('doc_3'), false, 'A conta não mostra o endereço inteiro.'), 'refused',
  'a person decides on the case');
select tests.sign_out();
select results_eq(
  $$ select status, edited, final_output ->> 'decisao' from ai.approvals where id = '00000000-0000-4000-8000-0000000000a1' $$,
  $$ values ('approved', true, 'recusar') $$, 'and the approval is decided as they did, counted as a correction');
select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.case_document_decided('00000000-0000-4000-8000-0000000000a1'), 'nothing',
  'the work that follows the approval finds it decided');

-- ---------- What is not essential; the limit; an expired reservation ----------

insert into cases.needs (org_id, case_id, party_id, key, name, kind, essential)
values (tests.id('firm_a'), tests.id('case_a'), null, 'fotos', 'Fotos do problema', 'evidence', false);
select throws_ok(format('select api.link_not_have(%L, %L)', current_setting('tests.token'), tests.id('need_addr')), '22023',
  'need_essential', 'an essential document is never answered "não tenho"');
select is(api.link_not_have(current_setting('tests.token'), (select id from cases.needs where key = 'fotos' and case_id = tests.id('case_a'))), 'not_have',
  'one that is not essential is');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,needs,dispensable_owed}', '0', 'and the case goes on without it');
select tests.keep('doc_4', (select document_id from api.link_upload_reserve(current_setting('tests.token'),
  tests.id('need_addr'), 'conta3.pdf', 'application/pdf', 2000)));
update docs.files set reserved_until = now() - interval '1 minute'
where id = (select file_id from docs.case_documents where id = tests.id('doc_4'));
select set_config('app.actor', '', true); -- each command of a link is a transaction of its own
select is(worker.reservation_expire((select file_id from docs.case_documents where id = tests.id('doc_4'))), 'expired',
  'a reservation never finished expires');
select ok(not exists (select 1 from docs.case_documents where id = tests.id('doc_4'))
  and (select state from cases.needs where id = tests.id('need_addr')) = 'refused',
  'with its document, the need back to what the others say');
update ref.settings set value = '3'::jsonb where key = 'link_files_max';
select throws_ok(format('select * from api.link_upload_reserve(%L, %L, %L, %L, %s)', current_setting('tests.token'),
  tests.id('need_addr'), 'conta4.pdf', 'application/pdf', 2000), '22023', 'too_many_files', 'a link takes a limited number of files');

select * from finish();
