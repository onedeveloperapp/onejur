-- The firm's people (docs/PLANO.md F3; parity CA-092, CA-096, CA-097), with two firms: who a case is opened for becomes
-- the firm's client, a person only registered stays a contact; the list by stage of the funnel, searched by name (word
-- by word, in any order), CPF or phone, with its counts matching it, a page past the last one reading the last; a case
-- opened from a person's page is that person's, with nothing typed
-- again; the person's page in one read, with their cases, documents and papers; the search at the top, people first,
-- then cases; a person registered with no case, a CPF the firm has answering as that person; the word about marketing,
-- with how it was given; and nothing across firms.
select plan(39);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'),
       (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
insert into core.people (org_id, full_name, cpf, phone)
values (tests.id('firm_a'), 'Carlos Contato Teste', '11144477735', '62988887777'),
       (tests.id('firm_b'), 'Maria Outra Firma', '12345678909', null);
select tests.keep('carlos', (select id from core.people where cpf = '11144477735'));
select tests.keep('maria_b', (select id from core.people where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_1', (api.open_case(tests.id('area_a'),
  '{"full_name": "Joana Cliente Teste", "cpf": "529.982.247-25", "phone": "62999990000"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('joana', (select person_id from cases.parties where case_id = tests.id('case_1')));
select tests.sign_out();

select is((select funnel_stage from core.people where id = tests.id('joana')), 'client',
  'who a case is opened for becomes the firm''s client');
select is((select funnel_stage from core.people where id = tests.id('carlos')), 'contact',
  'a person only registered stays a contact');

-- ---------- The list and its counts ----------

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select full_name, funnel_stage, open_cases, closed_cases, total::int
                     from api.people_list(null, null, 1, 25) $$,
  $$ values ('Carlos Contato Teste', 'contact', 0, 0, 2), ('Joana Cliente Teste', 'client', 1, 0, 2) $$,
  'the list holds the firm''s people by name, with their open and closed cases');
select results_eq($$ select full_name from api.people_list('client', null, 1, 25) $$,
  $$ values ('Joana Cliente Teste') $$, 'a stage of the funnel filters the list');
select results_eq($$ select todos::int, client::int, lead::int, unqualified::int, contact::int from api.people_counts() $$,
  $$ values (2, 1, 0, 0, 1) $$, 'the counts say what each filter holds');
select results_eq($$ select full_name from api.people_list(null, '982.247', 1, 25) $$,
  $$ values ('Joana Cliente Teste') $$, 'a part of the CPF finds the person');
select results_eq($$ select full_name from api.people_list(null, '8888 7777', 1, 25) $$,
  $$ values ('Carlos Contato Teste') $$, 'a part of the phone too');
select results_eq($$ select full_name from api.people_list(null, 'joana', 1, 25) $$,
  $$ values ('Joana Cliente Teste') $$, 'and the name, in any case');
select is((select count(*)::int from api.people_list(null, 'Maria Outra', 1, 25)), 0,
  'another firm''s person is never found');
select is((select count(*)::int from api.people_list(null, null, 2, 1)), 1, 'a page at a time');
select results_eq($$ select full_name from api.people_list(null, 'TESTE contato', 1, 25) $$,
  $$ values ('Carlos Contato Teste') $$, 'a name is found word by word, in any order');
select results_eq($$ select full_name from api.people_list(null, null, 9, 1) $$,
  $$ values ('Joana Cliente Teste') $$, 'a page past the last one reads the last one');

-- ---------- A case opened from the person's page ----------

select throws_ok(format('select api.open_case(%L, %L, null, null)', tests.id('area_a'),
  jsonb_build_object('id', tests.id('maria_b'))), 'P0002', 'person_not_found', 'another firm''s person is none');
select tests.keep('case_2', (api.open_case(tests.id('area_a'),
  jsonb_build_object('id', tests.id('carlos'), 'full_name', 'Outro Nome', 'phone', '62911112222'), null, null) ->> 'case')::uuid);
select is((select person_id from cases.parties where case_id = tests.id('case_2')), tests.id('carlos'),
  'a case opened from a person''s page is that person''s');
select results_eq($$ select full_name, phone, funnel_stage from core.people where id = tests.id('carlos') $$,
  $$ values ('Carlos Contato Teste', '62988887777', 'client') $$,
  'nothing typed again changes the record, and the contact becomes a client');
select is((select count(*)::int from core.people where org_id = tests.id('firm_a')), 2, 'and no one new is made');

-- ---------- The person's page ----------

select is((api.person_page(tests.id('joana')) -> 'person' ->> 'full_name'), 'Joana Cliente Teste', 'the page reads the person');
select is(jsonb_array_length(api.person_page(tests.id('joana')) -> 'cases'), 1, 'with their case');
select is((api.person_page(tests.id('joana')) -> 'cases' -> 0 ->> 'number')::int, 1, 'by its number');
select is(api.person_page(tests.id('joana')) -> 'documents', '[]'::jsonb, 'with no document sent yet');
select is(api.person_page(tests.id('maria_b')), null, 'another firm''s person is not read');

-- ---------- The search at the top ----------

select is(jsonb_array_length(api.search_everything('Teste') -> 'people'), 2, 'the search finds the firm''s people');
select is((api.search_everything('Joa') -> 'people' -> 0 ->> 'full_name'), 'Joana Cliente Teste', 'by the start of the name');
select is((api.search_everything('Joa') -> 'cases' -> 0 ->> 'number')::int, 1, 'and their cases');
select is((api.search_everything('2') -> 'cases' -> 0 ->> 'people'), 'Carlos Contato Teste',
  'a case by its number, though a digit alone finds no one');
select is(api.search_everything('J'), null, 'a single letter searches nothing');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.search_everything('Teste') -> 'people'), 0, 'another firm finds none of them');
select tests.sign_out();

-- ---------- A person registered with no case ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('saved', (api.save_person('{"full_name": "Beatriz Nova Teste", "phone": "(62) 97777-6666"}'::jsonb,
  '{}'::jsonb) ->> 'person')::uuid);
select results_eq($$ select full_name, phone, funnel_stage, org_id from core.people where id = tests.id('saved') $$,
  $$ values ('Beatriz Nova Teste', '62977776666', 'contact', tests.id('firm_a')) $$,
  'a person registered with no case comes in as a contact');
select is((api.save_person('{"full_name": "Outro Nome", "cpf": "529.982.247-25", "email": "joana@exemplo.test"}'::jsonb,
  '{}'::jsonb) ->> 'known')::boolean, true, 'a CPF the firm has answers as that person');
select results_eq($$ select full_name, email, funnel_stage from core.people where id = tests.id('joana') $$,
  $$ values ('Joana Cliente Teste', 'joana@exemplo.test', 'client') $$,
  'what came fills only what the record lacks, and a client stays a client');
select ok(exists (select 1 from ops.audit_events where action = 'core.person_saved' and entity_id = tests.id('saved')::text
  and metadata = '{"known": false}'::jsonb), 'the registration is on the record, never the person''s data');
select throws_ok($$ select api.save_person('{"full_name": "Ab"}'::jsonb, null) $$, '22023', 'person_name_invalid',
  'a name that is none');

-- ---------- Marketing ----------

select throws_ok(format('select api.set_person_marketing(%L, true, null)', tests.id('joana')), '22023', 'how_required',
  'the word about marketing says how it was given');
select is(api.set_person_marketing(tests.id('joana'), true, 'phone'), 'off', 'a person''s word that they want no marketing');
select results_eq($$ select marketing_off_how, marketing_off_by from core.people where id = tests.id('joana') $$,
  $$ values ('phone', tests.id('person_a')) $$, 'kept with how and who registered it');
select is(api.set_person_marketing(tests.id('joana'), true, 'message'), 'unchanged', 'said again, it stays as first said');
select is((api.person_page(tests.id('joana')) -> 'person' -> 'marketing_off' ->> 'how'), 'phone', 'the page says it');
select is(api.set_person_marketing(tests.id('joana'), false, null), 'on', 'and that they want it again');
select throws_ok(format('select api.set_person_marketing(%L, true, %L)', tests.id('maria_b'), 'phone'), 'P0002',
  'person_not_found', 'another firm''s person is none');
select tests.sign_out();

select * from finish();
