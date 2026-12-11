-- The trail of entries (parity OP-022, ID-014), with two firms: each session the sign-in service opens is a row, and
-- the moment it passes the second factor another; a refresh records nothing; recording never stops a sign-in; the
-- trail only grows and nobody of a firm reads the table. The person reads their own sign-ins and the support's visits
-- to their account, never another person's, never the operator's name, and only in a session that used the factor.
-- The record of an access outlives the account until its month leaves (12 months, D10's recommendation).
select plan(24);

select tests.two_firms();
select tests.operator();
select tests.keep('loner', tests.person('sem.escritorio'));

-- ---------- What the sign-in service writes ----------

select tests.keep('s1', gen_random_uuid());
insert into auth.sessions (id, user_id, created_at, updated_at, aal, ip, user_agent)
values (tests.id('s1'), tests.id('person_a'), now(), now(), 'aal1', '203.0.113.7',
  'Mozarella/5.0 (Windows NT 10.0) Navegador/120.0');
select results_eq(
  $$ select event, aal, host(ip), user_agent from ops.access_events where session_id = tests.id('s1') $$,
  $$ values ('signin', 'aal1', '203.0.113.7', 'Mozarella/5.0 (Windows NT 10.0) Navegador/120.0') $$,
  'a session opened is a sign-in with its address and agent, at aal1 as the service opens it'
);
update auth.sessions set updated_at = now(), refreshed_at = now()::timestamp where id = tests.id('s1');
select is((select count(*)::int from ops.access_events where session_id = tests.id('s1')), 1,
  'a refresh records nothing');
update auth.sessions set aal = 'aal2', factor_id = gen_random_uuid() where id = tests.id('s1');
select results_eq(
  $$ select event, aal from ops.access_events where session_id = tests.id('s1') order by id $$,
  $$ values ('signin', 'aal1'), ('factor', 'aal2') $$,
  'passing the second factor is a row of its own, on the same session'
);
update auth.sessions set aal = 'aal2' where id = tests.id('s1');
select is((select count(*)::int from ops.access_events where session_id = tests.id('s1')), 2,
  'the same level again records nothing');

select tests.keep('s2', gen_random_uuid());
insert into auth.sessions (id, user_id, created_at, updated_at, aal, user_agent)
values (tests.id('s2'), tests.id('person_a'), now(), now(), 'aal1', repeat('x', 900));
select is((select char_length(user_agent) from ops.access_events where session_id = tests.id('s2')), 512,
  'a long agent is cut at 512 characters');

-- A failure of the trail never stops a sign-in: it counts an alert, with no personal data.
create function tests.refuse() returns trigger language plpgsql as $f$ begin raise exception 'probe'; end $f$;
create trigger access_events_probe before insert on ops.access_events for each row execute function tests.refuse();
select tests.keep('s3', gen_random_uuid());
select lives_ok(
  $$ insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (tests.id('s3'), tests.id('person_b'), now(), now(), 'aal1') $$,
  'a sign-in goes on when the trail cannot record it'
);
select is((select count(*)::int from ops.access_events where session_id = tests.id('s3')), 0, 'nothing is recorded');
select is((select key from ops.alerts where kind = 'database' and key = 'access_trail'), 'access_trail',
  'and the database counts an alert of the trail');
drop trigger access_events_probe on ops.access_events;

-- ---------- The trail only grows, and no firm reads it ----------

select throws_ok($$ update ops.access_events set ip = '198.51.100.1' where session_id = tests.id('s1') $$, '42501',
  'audit_append_only', 'no row of the trail is ever changed');
select throws_ok($$ delete from ops.access_events where session_id = tests.id('s1') $$, '42501',
  'audit_append_only', 'nor deleted');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select count(*) from ops.access_events $$, '42501', null, 'a person of a firm reads no table of it');
select tests.sign_out();
select is((select c.keep from ref.partitions p join ops.retention_policies c on c.class = p.retention_class
   where p.table_name = 'ops.access_events'), interval '12 months',
  'a month of the trail leaves whole after 12 months (D10)');

-- ---------- What the person reads ----------

-- A sign-in of person_b from her own address, and an ended visit of the support to person_a's account.
insert into auth.sessions (id, user_id, created_at, updated_at, aal, ip)
values (gen_random_uuid(), tests.id('person_b'), now(), now(), 'aal2', '198.51.100.9');
insert into ops.support_visits (operator_id, operator_session, user_id, org_id, reason, started_at, ends_at, ended_at)
values (tests.id('operator'), gen_random_uuid(), tests.id('person_a'), tests.id('firm_a'),
  'Conferir o convite que não chegou', now() - interval '2 hours', now() - interval '1 hour',
  now() - interval '90 minutes');
select tests.keep('s4', tests.sign_in(tests.id('person_a')));

select is((api.my_access_trail() -> 'rows' -> 0 ->> 'current')::boolean, true,
  'the newest entry is the session reading now');
select is((select count(*)::int from jsonb_array_elements(api.my_access_trail() -> 'rows') r
  where r ->> 'kind' = 'signin'), 4, 'the person reads her four sign-ins');
select ok(not exists (select 1 from jsonb_array_elements(api.my_access_trail() -> 'rows') r
  where r ->> 'ip' = '198.51.100.9'), 'never another person''s');
select is((select r ->> 'ip' from jsonb_array_elements(api.my_access_trail() -> 'rows') r
  where r ->> 'agent' like 'Mozarella%'), '203.0.113.7', 'with the address of each');
select ok((select (r ->> 'factor_at') is not null from jsonb_array_elements(api.my_access_trail() -> 'rows') r
  where r ->> 'agent' like 'Mozarella%'), 'and when that session passed the second factor');
select ok((select (r ->> 'factor_at') is null from jsonb_array_elements(api.my_access_trail() -> 'rows') r
  where r ->> 'agent' like 'xxx%'), 'a session that never passed it says so');
select results_eq(
  $$ select r ->> 'reason', (r ->> 'live')::boolean, r ? 'operator', (r ->> 'ended_at') is not null
     from jsonb_array_elements(api.my_access_trail() -> 'rows') r where r ->> 'kind' = 'visit' $$,
  $$ values ('Conferir o convite que não chegou', false, false, true) $$,
  'the support''s visit, ended, with its reason and never the operator''s name'
);
select tests.sign_out();

select tests.claims(tests.id('person_a'), tests.id('s4'), 'aal1');
select throws_ok($$ select api.my_access_trail() $$, '42501', 'not_allowed', 'never in a session at aal1');
select tests.sign_out();

select tests.sign_in(tests.id('loner'));
select is(jsonb_array_length(api.my_access_trail() -> 'rows'), 1, 'a person with no firm reads her own too');
select tests.sign_out();

-- Twenty a page, and the next page exists.
insert into auth.sessions (id, user_id, created_at, updated_at, aal)
select gen_random_uuid(), tests.id('person_b'), now(), now(), 'aal2' from generate_series(1, 21);
select tests.sign_in(tests.id('person_b'));
select ok((api.my_access_trail() ->> 'more')::boolean and jsonb_array_length(api.my_access_trail() -> 'rows') = 20,
  'twenty a page, and more says another exists');
select is(jsonb_array_length(api.my_access_trail(2) -> 'rows'), 3, 'the second page has the rest');
select tests.sign_out();

-- ---------- The record outlives the account ----------

delete from auth.users where id = tests.id('loner');
select is((select count(*)::int from ops.access_events where user_id = tests.id('loner')), 1,
  'deleting an account leaves its entries until their month leaves');

select * from finish();
