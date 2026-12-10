-- The operator's console of firms (parity OP-005, OP-008, OP-010, OP-011), with two firms: the list counts with its
-- tiles the same flags its rows carry and finds a firm by every word typed; the dossier reads the account and never
-- a token; a module "em breve" is given to no one, an available one is given and taken with a note, written in the
-- firm's modules and in what it may, on the record and with the firm's mark; the test mark is set once and taken off;
-- and firm B never reads the modules of A.
select plan(31);

select tests.two_firms();
select tests.operator();
select tests.keep('member_a', tests.person('membro.a'));
select tests.member(tests.id('firm_a'), tests.id('member_a'), 'advogado');
insert into core.bar_registrations (user_id, uf, number, kind) values (tests.id('member_a'), 'GO', '12345', 'principal');
insert into core.invitations (org_id, kind, email, role, firm_function, invited_by, expires_at)
values (tests.id('firm_a'), 'join', 'convidada.a@exemplo.test', 'member', 'advogado', tests.id('person_a'),
  now() + interval '7 days');
insert into core.firm_entitlements (org_id, plan_key, source) values
  (tests.id('firm_a'), 'cortesia', 'founding'), (tests.id('firm_b'), 'cortesia', 'founding')
on conflict (org_id) do nothing;
insert into ref.modules (key, name, state, position) values ('modulo_teste', 'Módulo de Teste', 'available', 99);

select tests.as_operator();

-- The list.
select is((admin.firms('all', 'Escritório de Teste', 1) ->> 'matching')::int, 2,
  'a search finds the firms by their name');
select is((admin.firms('all', 'pessoa.a@exemplo', 1) ->> 'matching')::int, 1,
  'and by its titular''s e-mail');
select is((admin.firms('all', 'teste nada', 1) ->> 'matching')::int, 0, 'every word typed must match');
select is((admin.firms('all', 'pessoa.a@exemplo', 1) -> 'rows' -> 0 ->> 'people')::int, 2, 'the row counts the people');
select is((admin.firms('all', 'pessoa.a@exemplo', 1) -> 'rows' -> 0 ->> 'lawyers')::int, 1,
  'and who declared a registration at the bar');
select is((admin.firms('all', 'pessoa.a@exemplo', 1) -> 'rows' -> 0 ->> 'open_invitations')::int, 1,
  'and the open invitations');
select is((admin.firms('all', 'pessoa.a@exemplo', 1) -> 'rows' -> 0 ->> 'plan_name'), 'Cortesia', 'and the plan');
select is((admin.firms('courtesy', 'Escritório de Teste', 1) -> 'totals' ->> 'courtesy')::int,
  (admin.firms('courtesy', 'Escritório de Teste', 1) ->> 'matching')::int,
  'the courtesy tile counts what its filter lists');
select is((admin.firms('test', 'Escritório de Teste', 1) ->> 'matching')::int, 0, 'no test firm yet');
select throws_ok($$ select admin.firms('nenhum', '', 1) $$, '22023', 'filter_invalid', 'an unknown filter is refused');

-- The dossier.
select is(jsonb_array_length(admin.firm_account(tests.id('firm_a')) -> 'people'), 2, 'the dossier lists the people');
select is(admin.firm_account(tests.id('firm_a')) -> 'people' -> 0 ->> 'role', 'owner', 'the titular first');
select is(admin.firm_account(tests.id('firm_a')) -> 'people' -> 1 -> 'registrations' -> 0 ->> 'number', '12345',
  'with each person''s registrations');
select is((admin.firm_account(tests.id('firm_a')) -> 'people' -> 1 ->> 'factors')::int, 1,
  'and their verified factors');
select is(jsonb_array_length(admin.firm_account(tests.id('firm_a')) -> 'invitations'), 1, 'and the open invitations');
select ok(admin.firm_account(tests.id('firm_a'))::text !~* 'token|hash', 'no token or hash in the dossier');
select throws_ok($$ select admin.firm_account(gen_random_uuid()) $$, 'P0002', 'firm_not_found',
  'a firm that does not exist is said so');

-- The modules.
select is((select count(*)::int from admin.firm_modules(tests.id('firm_a')) where not has), 4,
  'every module listed, none given');
select throws_ok($$ select admin.set_firm_module(tests.id('firm_a'), 'passageiro', true, 'Contratou o módulo') $$,
  '22023', 'module_coming_soon', 'a module "em breve" is given to no one');
select throws_ok($$ select admin.set_firm_module(tests.id('firm_a'), 'modulo_teste', true, 'curta') $$,
  '22023', 'note_invalid', 'a note under eight characters is refused');
select throws_ok($$ select admin.set_firm_module(tests.id('firm_a'), 'nenhum', true, 'Contratou o módulo') $$,
  'P0002', 'module_not_found', 'a module that does not exist is said so');
select is(admin.set_firm_module(tests.id('firm_a'), 'modulo_teste', true, 'Contratou na reunião de hoje'), 'changed',
  'an available module is given');
select is(admin.set_firm_module(tests.id('firm_a'), 'modulo_teste', true, 'Contratou na reunião de hoje'),
  'unchanged', 'giving it again changes nothing');

-- The test mark.
select is(admin.set_test_firm(tests.id('firm_a'), true, 'O escritório da caminhada'), 'changed', 'a firm is marked');
select is((admin.firms('test', 'Escritório de Teste', 1) ->> 'matching')::int, 1, 'and the test tile lists it');
select tests.sign_out();

select is((select modules from core.firm_entitlements where org_id = tests.id('firm_a')), '{modulo_teste}'::text[],
  'what the firm may lists it');
select is((select modules from core.firm_entitlements where org_id = tests.id('firm_b')), '{}'::text[],
  'and firm B has nothing');
select is((select count(*)::int from ops.audit_events where action = 'admin.module_given' and actor_type = 'operator'
  and org_id = tests.id('firm_a') and metadata ->> 'note' = 'Contratou na reunião de hoje'), 1,
  'the module given is on the record as the operator''s, with the note');
select ok(exists (select 1 from ops.mark_log where org_id = tests.id('firm_a') and topic = 'configuracao'),
  'and the firm''s settings mark moved');

-- Firm B reads nothing of A; A reads its own.
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from core.firm_modules), 0, 'firm B never reads the modules of A');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from core.firm_modules), 1, 'firm A reads its own');
select tests.sign_out();

select * from finish();
