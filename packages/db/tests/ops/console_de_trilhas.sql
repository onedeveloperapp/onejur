-- The operator's console of the trails (parity OP-021), with two firms: only the operator at aal2 reads them, a page of
-- fifty in the database, newest first; the trail of what was done with what each action means, its author and its
-- firm, one firm's alone when asked, and a search that matches every word; the entries with each sign-in and when it
-- passed the second factor, each visit with the operator who opened it, and a deleted account's rows kept, unnamed.
select plan(19);

select tests.two_firms();
select tests.operator();
select tests.keep('gone', tests.person('excluida'));

-- What was done: an act of each firm, by its titular, and fifty-one more of firm B to page through.
insert into ops.audit_events (org_id, actor_id, actor_type, action, entity_type, entity_id, metadata, created_at)
values
  (tests.id('firm_a'), tests.id('person_a'), 'person', 'tests.probe', 'teste', 'marco-a', '{"nota": "agenda de março"}',
   now() - interval '1 minute'),
  (tests.id('firm_b'), tests.id('person_b'), 'person', 'tests.probe', 'teste', 'marco-b', '{}',
   now() - interval '2 minutes');
insert into ops.audit_events (org_id, actor_type, action, entity_type, entity_id, created_at)
select tests.id('firm_b'), 'system', 'tests.probe', 'lote', 'lote-' || g, now() - interval '1 hour' - g * interval '1 second'
from generate_series(1, 51) g;

-- The entries: a sign-in of each titular that passed the factor, one that stopped at it, and a support visit.
insert into auth.sessions (id, user_id, created_at, updated_at, aal, ip, user_agent) values
  (gen_random_uuid(), tests.id('person_a'), now(), now(), 'aal2', '203.0.113.21', 'Navegador de teste A'),
  (gen_random_uuid(), tests.id('person_b'), now(), now(), 'aal1', '203.0.113.22', 'Navegador de teste B'),
  (gen_random_uuid(), tests.id('gone'), now(), now(), 'aal2', '203.0.113.23', 'Navegador de teste C');
insert into ops.support_visits (operator_id, operator_session, user_id, org_id, reason, started_at, ends_at)
values (tests.id('operator'), gen_random_uuid(), tests.id('person_a'), tests.id('firm_a'),
  'Ver a agenda que não abre', now() - interval '10 minutes', now() + interval '20 minutes');
delete from auth.users where id = tests.id('gone');

-- ---------- Who reads ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.audit_events() $$, '42501', null, 'a titular reads no console of the trail');
select throws_ok($$ select admin.access_events() $$, '42501', null, 'nor of the entries');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select admin.audit_events() $$, '42501', 'not_operator', 'an operator at aal1 reads no trail');
select throws_ok($$ select admin.access_events() $$, '42501', 'not_operator', 'nor the entries');
select tests.sign_out();

-- ---------- What was done ----------

select set_config('tests.events', ((select count(*) from ops.audit_events) + 1)::text, true);
select tests.as_operator();
select throws_ok($$ select admin.audit_events(repeat('x', 121)) $$, '22023', 'search_invalid',
  'a search over 120 characters is refused');
select ok(jsonb_array_length(admin.audit_events() -> 'rows') = 50 and (admin.audit_events() ->> 'more')::boolean,
  'fifty a page, and more says another exists');
select results_eq(
  $$ select r ->> 'entity_id', r ->> 'actor_name', r ->> 'firm_name', r ->> 'description'
     from jsonb_array_elements(admin.audit_events('', 1, tests.id('firm_a')) -> 'rows') r
     where r ->> 'action' = 'tests.probe' $$,
  $$ values ('marco-a', 'Pessoa A', 'Escritório de Teste A', 'Uma ação de teste.') $$,
  'one firm''s trail alone, with its author, its firm and what the action means'
);
select ok(not exists (select 1 from jsonb_array_elements(admin.audit_events('', 1, tests.id('firm_a')) -> 'rows') r
  where r ->> 'org_id' = tests.id('firm_b')::text), 'never another firm''s in it');
select is(admin.audit_events('', 1, tests.id('firm_a')) ->> 'firm', 'Escritório de Teste A', 'and says which firm');
select tests.sign_out();
insert into ops.audit_events (org_id, actor_type, action, entity_type, entity_id)
values (null, 'system', 'tests.probe', 'person', tests.id('person_b')::text);
select tests.as_operator();
select is((select r ->> 'entity_name' from jsonb_array_elements(admin.audit_events('', 1) -> 'rows') r
  where r ->> 'entity_type' = 'person'), 'Pessoa B', 'an act on a person names her');
select is((select array_agg(r ->> 'entity_id') from jsonb_array_elements(admin.audit_events('março agenda') -> 'rows') r),
  array['marco-a'], 'every word typed must match, in what the event kept too');
select is(jsonb_array_length(admin.audit_events('', 2) -> 'rows'), current_setting('tests.events')::int - 50,
  'the second page has the rest');

-- ---------- The entries ----------

select is((select r ->> 'name' from jsonb_array_elements(admin.access_events('203.0.113.21') -> 'rows') r),
  'Pessoa A', 'a sign-in found by its address, with the person''s name');
select ok((select (r ->> 'factor_at') is not null from jsonb_array_elements(admin.access_events('203.0.113.21') -> 'rows') r),
  'and when it passed the second factor');
select ok((select (r ->> 'factor_at') is null from jsonb_array_elements(admin.access_events('203.0.113.22') -> 'rows') r),
  'one that stopped at the factor says so');
select results_eq(
  $$ select r ->> 'name', r ->> 'operator_name', r ->> 'firm_name', (r ->> 'live')::boolean
     from jsonb_array_elements(admin.access_events('agenda abre') -> 'rows') r $$,
  $$ values ('Pessoa A', 'Operadora', 'Escritório de Teste A', true) $$,
  'a visit with the person visited, the operator who opened it, the firm, live'
);
select results_eq(
  $$ select r ->> 'name', r ->> 'email', r ->> 'ip'
     from jsonb_array_elements(admin.access_events('203.0.113.23') -> 'rows') r $$,
  $$ values (null::text, null::text, '203.0.113.23') $$,
  'a deleted account keeps its entries, with no name'
);
select is(jsonb_array_length(admin.access_events('nada-que-exista') -> 'rows'), 0, 'a search that matches nothing');
select ok((admin.access_events() -> 'rows' -> 0 ->> 'at')::timestamptz >=
  (admin.access_events() -> 'rows' -> 1 ->> 'at')::timestamptz, 'newest first');
select tests.sign_out();

select * from finish();
