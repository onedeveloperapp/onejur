-- The foundation: the schemas and roles of 0001, the migrator's own records, and that nothing is open by default.
select plan(17);

select has_schema(s, format('the schema %s exists', s))
from unnest(array['core', 'ops', 'ref', 'docs', 'msg', 'api', 'admin', 'worker', 'private', 'live']) as s;

select has_role('operator', 'the operator role exists');
select has_role('onejuri_worker', 'the worker role exists');

select is(
  (select name from ops.environment),
  'testes',
  'the database says which environment it is'
);

select ok(
  (select checksum ~ '^[0-9a-f]{64}$' from ops.schema_migrations where number = 1),
  'the migration 0001 is recorded with its checksum'
);

select is(
  (select kind from ops.repeatable_objects where path = 'grants/esquemas.sql'),
  'grants',
  'the repeatable grants of the schemas are recorded'
);

select ok(not has_schema_privilege('anon', 'core', 'usage'), 'anon does not reach core');
select ok(not has_schema_privilege('authenticated', 'admin', 'usage'), 'a signed-in person does not reach admin');

select * from finish();
