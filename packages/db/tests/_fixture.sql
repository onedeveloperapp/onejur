-- The fixture every database test starts from (docs/PLANO.md 4.8): invented people only, two firms in every file
-- that touches firm data, and a sign-in the way the server does it (a session row, the claims, the role). Applied to
-- the template after the migrations, only in test databases.
create schema if not exists tests;
grant usage on schema tests to public;

-- An id the file keeps across role changes (a setting of the transaction, readable by any role).
create or replace function tests.id(key text) returns uuid
language sql stable as $$ select nullif(current_setting('tests.' || key, true), '')::uuid $$;

create or replace function tests.keep(key text, value uuid) returns uuid
language sql as $$ select set_config('tests.' || key, value::text, true)::uuid $$;

-- A person with a confirmed account and its profile (made by the trigger on auth.users, as in the service), with a
-- verified second factor, as every person of a firm has one (D3); without it when asked. Addresses end in .test.
create or replace function tests.person(label text, verified_factor boolean default true) returns uuid
language plpgsql as $$
declare
  person uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role, created_at, updated_at, email_confirmed_at, raw_user_meta_data)
  values (person, label || '@exemplo.test', 'authenticated', 'authenticated', now(), now(), now(),
    jsonb_build_object('display_name', initcap(replace(label, '.', ' '))));
  if verified_factor then
    insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
    values (gen_random_uuid(), person, 'totp', 'verified', now(), now());
  end if;
  return person;
end
$$;

create or replace function tests.firm(name text, owner uuid, owner_function core.firm_function default 'socio')
returns uuid
language plpgsql as $$
declare
  firm uuid;
begin
  -- An invented firm runs on the simulators, as the operator keeps them for one (the user, 2026-12-16).
  insert into core.firms (name, created_by, stand_ins_since) values (name, owner, now()) returning id into firm;
  insert into core.memberships (org_id, user_id, role, firm_function) values (firm, owner, 'owner', owner_function);
  return firm;
end
$$;

create or replace function tests.member(
  firm uuid, person uuid, fn core.firm_function default 'advogado', r core.firm_role default 'member'
) returns void
language sql as $$
  insert into core.memberships (org_id, user_id, role, firm_function) values (firm, person, r, fn)
$$;

-- Firms A and B, each with its owner; the ids are kept as firm_a, firm_b, person_a and person_b.
create or replace function tests.two_firms() returns void
language plpgsql as $$
declare
  pa uuid := tests.keep('person_a', tests.person('pessoa.a'));
  pb uuid := tests.keep('person_b', tests.person('pessoa.b'));
begin
  perform tests.keep('firm_a', tests.firm('Escritório de Teste A', pa));
  perform tests.keep('firm_b', tests.firm('Escritório de Teste B', pb));
end
$$;

-- The claims and the role of a signed-in person for the rest of the transaction, as the server sets them.
-- At aal2 unless asked: the session of a person of a firm used the second factor (D3).
create or replace function tests.claims(person uuid, session uuid, aal text default 'aal2') returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', person, 'role', 'authenticated', 'aal', aal, 'session_id', session)::text,
    true
  );
  perform set_config('app.firm', '', true);
  perform set_config('app.operator', '', true);
  perform set_config('app.visit', '', true);
  perform set_config('app.visit_id', '', true);
  perform set_config('role', 'authenticated', true);
end
$$;

-- Signs a person in: a live session row, then the claims. Returns the session's id.
create or replace function tests.sign_in(person uuid, aal text default 'aal2') returns uuid
language plpgsql as $$
declare
  session uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (session, person, now(), now(), aal::auth.aal_level);
  perform tests.claims(person, session, aal);
  return session;
end
$$;

-- Back to the test's own role, with no claims.
create or replace function tests.sign_out() returns void
language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('app.firm', '', true);
  perform set_config('app.operator', '', true);
  perform set_config('app.visit', '', true);
  perform set_config('app.visit_id', '', true);
end
$$;

grant execute on all functions in schema tests to public;

-- Two actions only the tests record: one a person may record, one only the system or the AI may.
insert into ref.audit_actions (action, actor_types, description) values
  ('tests.probe', array['person', 'support', 'system'], 'Uma ação de teste.'),
  ('tests.system_only', array['system', 'ai'], 'Uma ação de teste que só o sistema registra.')
on conflict (action) do nothing;

-- The worker's role for the rest of the transaction, with no person's claims.
create or replace function tests.as_worker() returns void
language plpgsql as $$
begin
  perform tests.sign_out();
  perform set_config('role', 'app_worker', true);
end
$$;
grant execute on function tests.as_worker() to public;

-- Kinds only the tests run: one on the core lane, with a short lease and two retries, and one periodic.
insert into ops.job_kinds (kind, lane, trigger, lease_seconds, max_attempts, backoff_seconds) values
  ('tests.eco', 'core', 'E', 30, 3, '{1,2}'),
  ('tests.periodico', 'maintenance', 'P', 60, 3, '{10}')
on conflict (kind) do nothing;
insert into ops.schedules (kind, cadence, next_run) values ('tests.periodico', interval '1 hour', now() - interval '3 hours')
on conflict (kind) do nothing;

-- Kinds of attention and of OneJur's work only the tests use.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs) values
  ('tests.aviso', 'teste', 'bell', 'teste.aviso', null, '{}'),
  ('tests.so_advogado', 'teste', 'scales', 'teste.so_advogado', array['advogado']::core.firm_function[], '{}'),
  ('tests.so_gestao', 'teste', 'gear', 'teste.so_gestao', null, array['manages'])
on conflict (kind) do nothing;
insert into ref.work_kinds (kind, minutes, description) values ('tests.feito', 5, 'Um ato de teste.')
on conflict (kind) do nothing;

-- An operator (ops.operators), with a verified factor, kept as the id 'operator'.
create or replace function tests.operator(label text default 'operadora') returns uuid
language plpgsql as $$
declare
  person uuid := tests.keep('operator', tests.person(label));
begin
  insert into ops.operators (user_id) values (person);
  return person;
end
$$;
grant execute on function tests.operator(text) to public;

-- Signs the operator in the way the server does (src/infra/db.ts): a session at the level asked, the claims, then the
-- role operator and the mark that the transaction acts as the operator.
create or replace function tests.as_operator(aal text default 'aal2') returns uuid
language plpgsql as $$
declare
  session uuid := tests.sign_in(tests.id('operator'), aal);
begin
  perform set_config('app.operator', 'on', true);
  perform set_config('role', 'operator', true);
  return session;
end
$$;
grant execute on function tests.as_operator(text) to public;
