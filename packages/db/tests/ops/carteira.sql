-- The whole portfolio taken by who decides for the firm (docs/PLANO.md F9; parity TR-057, TB-060), with two firms:
-- only a sócio (or who manages a firm with no sócio) begins it, at aal2, never in a support visit; a lawyer and an
-- admin of a firm that has a sócio are refused; the record keeps the counts and nothing of anybody; the others who
-- decide or manage are told; the pages are read only by who began it, of their own firm, within the setting's minutes,
-- a page at a time with whether more follow; firm B never reads firm A's portfolio; the day's limit holds.
select plan(31);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('admin_a', tests.person('gestora.a'));
select tests.member(tests.id('firm_a'), tests.id('admin_a'), 'controladoria', 'admin');
insert into core.firm_areas (org_id, name, source)
values (tests.id('firm_a'), 'Consumidor', 'person'), (tests.id('firm_b'), 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João Souza Teste", "cpf": "11144477735"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);

update core.people set phone = '62999990001', email = 'maria@exemplo.test', city = 'Goiânia', uf = 'GO'
where org_id = tests.id('firm_a');
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('person_a'));
insert into core.bar_registrations (user_id, uf, number, kind) values (tests.id('person_a'), 'GO', '12345', 'principal');
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
  confirmed_on)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'Réplica', 15, 'day', current_date - 10, 'person',
  'open', current_date + 5, current_date + 5);
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, zone, mode, origin, attendee_user)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'conciliacao', '2099-03-20 13:30:00+00',
  'America/Manaus', 'videoconferencia', 'person', tests.id('person_a'));
select tests.keep('file_a', gen_random_uuid());
insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
values (tests.id('file_a'), tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/upload/' || tests.id('file_a'),
  'upload', 'identidade.pdf', 'application/pdf', 2048, repeat('a', 64), 'stored', now(), now());
insert into docs.case_documents (org_id, case_id, party_id, kind, file_id, source, state, decided_how, decided_at)
select tests.id('firm_a'), tests.id('case_a'), x.id, 'identity', tests.id('file_a'), 'client', 'accepted', 'onejur', now()
from cases.parties x where x.case_id = tests.id('case_a');

-- ---------- Who begins it ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.portfolio_begin() $$, '42501', 'not_allowed', 'a lawyer does not take the portfolio');
select tests.sign_out();

select tests.sign_in(tests.id('admin_a'));
select throws_ok($$ select api.portfolio_begin() $$, '42501', 'not_allowed',
  'nor who manages the account where a sócio decides');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.portfolio_begin() $$, '42501', 'factor_due', 'never without the second factor');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.portfolio_begin() $$, '42501', 'in_visit', 'never in a support visit');
select set_config('app.visit', '', true);
select tests.sign_out();

-- ---------- Begun on the record ----------

select tests.sign_in(tests.id('person_a'));
select set_config('tests.begun', api.portfolio_begin()::text, true);
select is(current_setting('tests.begun')::jsonb - 'export',
  '{"ok": true, "left": 2, "counts": {"casos": 1, "prazos": 1, "clientes": 1, "processos": 1, "audiencias": 1, "documentos": 1, "lancamentos": 0, "contas": 0}}'::jsonb,
  'the sócio begins it: how many rows each sheet holds and how many times are left today');
select set_config('tests.export', current_setting('tests.begun')::jsonb ->> 'export', true);
select tests.sign_out();

select is(
  (select metadata from ops.audit_events where id = current_setting('tests.export')::bigint),
  jsonb_build_object('sheets', current_setting('tests.begun')::jsonb -> 'counts'),
  'the record keeps the counts and nothing of anybody');
select results_eq(
  $$ select user_id from msg.notifications where message_key = 'trabalho.bell.portfolio_taken' order by user_id $$,
  $$ select tests.id('admin_a') $$,
  'who manages the account is told, and neither who took it nor a lawyer');

-- ---------- The pages ----------

select tests.sign_in(tests.id('person_a'));
select results_eq(
  format($$ select r ->> 'name', r ->> 'cpf', r ->> 'phone', r ->> 'email', r ->> 'city', r -> 'cases'
            from jsonb_array_elements(api.portfolio_page(%s, 'clientes', 0) -> 'rows') r $$, current_setting('tests.export')),
  $$ values ('Maria da Silva Teste', '52998224725', '62999990001', 'maria@exemplo.test', 'Goiânia', '[1]'::jsonb) $$,
  'the clients carry their CPF, telephone, e-mail and address, with their cases');
select results_eq(
  format($$ select r ->> 'area', r ->> 'stage', (r ->> 'is_test')::boolean
            from jsonb_array_elements(api.portfolio_page(%s, 'casos', 0) -> 'rows') r $$, current_setting('tests.export')),
  $$ select 'Consumidor', stage, false from cases.cases where id = tests.id('case_a') $$,
  'the cases carry their area and their stage');
select results_eq(
  format($$ select r ->> 'cnj', r ->> 'claimants', r -> 'lawyers'
            from jsonb_array_elements(api.portfolio_page(%s, 'processos', 0) -> 'rows') r $$, current_setting('tests.export')),
  $$ values ('00000018820998090001', null::text,
             jsonb_build_array(jsonb_build_object('name', 'Pessoa A', 'uf', 'GO', 'number', '12345'))) $$,
  'the lawsuits carry their lawyers with their registration at the bar');
select results_eq(
  format($$ select r ->> 'title', r ->> 'status', (r ->> 'due_on')::date
            from jsonb_array_elements(api.portfolio_page(%s, 'prazos', 0) -> 'rows') r $$, current_setting('tests.export')),
  $$ values ('Réplica', 'open', current_date + 5) $$,
  'the deadlines carry their day');
select results_eq(
  format($$ select r ->> 'day', r ->> 'time', r ->> 'zone', r ->> 'mode', r ->> 'attendee', r ->> 'status'
            from jsonb_array_elements(api.portfolio_page(%s, 'audiencias', 0) -> 'rows') r $$, current_setting('tests.export')),
  $$ values ('2099-03-20', '09:30', 'America/Manaus', 'videoconferencia', 'Pessoa A', 'scheduled') $$,
  'the hearings carry their day and hour on the clock of their zone, the zone, the mode and who goes');
select results_eq(
  format($$ select r ->> 'name', r ->> 'kind', r ->> 'person', (r ->> 'bytes')::int, r ? 'path'
            from jsonb_array_elements(api.portfolio_page(%s, 'documentos', 0) -> 'rows') r $$, current_setting('tests.export')),
  $$ values ('identidade.pdf', 'identity', 'Maria da Silva Teste', 2048, false) $$,
  'the documents are their index, never where the file is');
select is(api.portfolio_page(current_setting('tests.export')::bigint, 'clientes', 0) -> 'more', 'false'::jsonb,
  'a page says when no other follows');
select throws_ok(format($$ select api.portfolio_page(%s, 'modulo', 0) $$, current_setting('tests.export')),
  '22023', 'sheet_unknown', 'a sheet that does not exist yet is none');
select throws_ok(format($$ select api.portfolio_page(%s, 'clientes', 0) $$, current_setting('tests.export')::bigint + 1000),
  '42501', 'portfolio_not_begun', 'an export nobody began reads nothing');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok(format($$ select api.portfolio_page(%s, 'clientes', 0) $$, current_setting('tests.export')),
  '42501', 'factor_due', 'a page is never read without the second factor');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.portfolio_page(%s, 'clientes', 0) $$, current_setting('tests.export')),
  '42501', 'not_allowed', 'a lawyer of the firm does not read it');
select tests.sign_out();

select tests.sign_in(tests.id('admin_a'));
select throws_ok(format($$ select api.portfolio_page(%s, 'clientes', 0) $$, current_setting('tests.export')),
  '42501', 'not_allowed', 'nor who manages the account where a sócio decides');
select tests.sign_out();

-- ---------- Firm B ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok(format($$ select api.portfolio_page(%s, 'clientes', 0) $$, current_setting('tests.export')),
  '42501', 'portfolio_not_begun', 'firm B never reads firm A''s portfolio by its export');
select set_config('tests.begun_b', api.portfolio_begin()::text, true);
select is(current_setting('tests.begun_b')::jsonb -> 'counts',
  '{"casos": 1, "prazos": 0, "clientes": 1, "processos": 0, "audiencias": 0, "documentos": 0, "lancamentos": 0, "contas": 0}'::jsonb,
  'firm B counts only its own');
select results_eq(
  format($$ select r ->> 'name' from jsonb_array_elements(api.portfolio_page(%s, 'clientes', 0) -> 'rows') r $$,
         current_setting('tests.begun_b')::jsonb ->> 'export'),
  $$ values ('João Souza Teste') $$,
  'and reads only its own clients');
select tests.sign_out();

-- ---------- A firm with nothing ----------

select tests.keep('person_c', tests.person('pessoa.c'));
select tests.keep('firm_c', tests.firm('Escritório de Teste C', tests.id('person_c')));
select tests.sign_in(tests.id('person_c'));
select is(api.portfolio_begin(), '{"ok": false, "code": "empty"}'::jsonb, 'a firm with nothing to take is told so');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where org_id = tests.id('firm_c')), 0, 'and nothing is recorded');

-- ---------- A page at a time ----------

update ref.settings set value = value || '{"page_rows": 100}'::jsonb where key = 'portfolio_export';
insert into core.people (org_id, full_name)
select tests.id('firm_a'), 'Pessoa de Teste ' || n from generate_series(1, 150) n;
select tests.sign_in(tests.id('person_a'));
select is(
  (select jsonb_build_array(jsonb_array_length(p -> 'rows'), p -> 'more')
   from api.portfolio_page(current_setting('tests.export')::bigint, 'clientes', 0) p),
  '[100, true]'::jsonb, 'a page holds the setting''s rows and says another follows');
select is(
  (select jsonb_build_array(jsonb_array_length(p -> 'rows'), p -> 'more')
   from api.portfolio_page(current_setting('tests.export')::bigint, 'clientes', 100) p),
  '[51, false]'::jsonb, 'and the last says none does: the pages add up to the sheet');

-- ---------- The day's limit ----------

select is(api.portfolio_begin() ->> 'left', '1', 'the second of the day leaves one');
select is(api.portfolio_begin() ->> 'left', '0', 'the third leaves none');
select is(api.portfolio_begin(), '{"ok": false, "code": "daily_limit", "limit": 3}'::jsonb,
  'the fourth of the day is refused, with the limit');
select is((select count(*)::int from ops.audit_events where org_id = tests.id('firm_a') and action = 'work.portfolio_exported'),
  3, 'and is not recorded');
select tests.sign_out();

-- ---------- An export past its time ----------

insert into ops.audit_events (org_id, actor_id, actor_type, action, entity_type, entity_id, metadata, created_at)
values (tests.id('firm_a'), tests.id('person_a'), 'person', 'work.portfolio_exported', 'firm', tests.id('firm_a')::text,
  '{}'::jsonb, now() - interval '2 hours')
returning set_config('tests.old_export', id::text, true);
select tests.sign_in(tests.id('person_a'));
select throws_ok(format($$ select api.portfolio_page(%s, 'clientes', 0) $$, current_setting('tests.old_export')),
  '42501', 'portfolio_not_begun', 'the pages of an export are read only within the setting''s minutes');
select tests.sign_out();

select * from finish();
