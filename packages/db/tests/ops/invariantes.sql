-- The invariants generated from the catalog (docs/PLANO.md 4.8): what every table and function must be, checked
-- over every schema that holds them, so a new table or function cannot forget it.
select plan(12);

create temp table catalog_tables as
select n.nspname as schema, c.relname as name, c.oid, c.relrowsecurity as rls,
       exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'org_id' and not a.attisdropped)
         or (n.nspname, c.relname) = ('core', 'firms') as has_firm
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and not c.relispartition
  and n.nspname in ('core', 'billing', 'custody', 'cases', 'docs', 'lawsuits', 'filing', 'msg', 'work', 'fin', 'mkt', 'site', 'pub', 'ai', 'ref', 'ops', 'pax', 'analytics', 'test');

create temp table catalog_functions as
select n.nspname as schema, p.proname as name, p.oid, p.prosecdef as definer, p.proconfig as config, p.proacl as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('api', 'admin', 'worker', 'private', 'live', 'core', 'ops', 'ref', 'docs', 'msg');

select ok((select count(*) from catalog_tables) > 0, 'the catalog has tables to check');

select is_empty(
  $$ select schema || '.' || name from catalog_tables where not rls $$,
  'every table has row level security on'
);

select is_empty(
  $$ select t.schema || '.' || t.name from catalog_tables t
     where t.has_firm and not (
       exists (select 1 from pg_policy p where p.polrelid = t.oid and p.polname = 'firm_isolation' and p.polpermissive)
       and exists (select 1 from pg_policy p where p.polrelid = t.oid and p.polname = 'second_factor' and not p.polpermissive)
     ) $$,
  'every firm table has its generated isolation policy and the restrictive second-factor policy'
);

select is_empty(
  $$ select t.schema || '.' || t.name from catalog_tables t
     where has_table_privilege('anon', t.oid, 'select, insert, update, delete') $$,
  'anon has no privilege on any table'
);

select is_empty(
  $$ select f.schema || '.' || f.name from catalog_functions f
     where f.acl is null or exists (select 1 from aclexplode(f.acl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE') $$,
  'no function is executable by PUBLIC: every execute is granted by name'
);

select is_empty(
  $$ select f.schema || '.' || f.name from catalog_functions f
     where f.definer and not coalesce('search_path=""' = any(f.config), false) $$,
  'every security definer function has an empty search_path'
);

select is_empty(
  $$ select f.schema || '.' || f.name from catalog_functions f where f.definer and f.schema = 'live' $$,
  'no security definer function in live, the schema the Data API exposes'
);

select is_empty(
  $$ select r.rolname || ' ' || p.privilege
     from pg_roles r
     cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as p(privilege)
     where r.rolname in ('anon', 'authenticated', 'operator', 'app_server', 'app_worker')
       and has_table_privilege(r.rolname, 'ops.audit_events', p.privilege) $$,
  'no role of the platform writes the trail directly: only private.record_audit does'
);

select is_empty(
  $$ select schema || '.' || name from catalog_tables t
     where not exists (select 1 from ops.mark_sources m where m.table_name = t.schema || '.' || t.name) $$,
  'every table is declared for the marks: it moves one, it is reference data, or it is exempt with the reason'
);

select is_empty(
  $$ select m.table_name || ' ' || e.event from ops.mark_sources m
     cross join unnest(array['insert', 'update', 'delete']) as e(event)
     where m.state = 'marks' and not exists (
       select 1 from pg_trigger g
       where g.tgrelid = m.table_name::regclass and g.tgname = 'marks_' || e.event and not g.tgisinternal
     ) $$,
  'every table that moves a mark has its three generated statement triggers'
);

select is_empty(
  $$ select m.table_name || ' ' || e.event from ops.mark_sources m
     cross join unnest(array['insert', 'update', 'delete']) as e(event)
     where m.state = 'reference' and not exists (
       select 1 from pg_trigger g
       where g.tgrelid = m.table_name::regclass and g.tgname = 'platform_' || e.event and not g.tgisinternal
     ) $$,
  'every table of reference data moves the platform''s revision'
);

select is_empty(
  $$ select t.schema || '.' || t.name || '.' || a.attname from catalog_tables t
     join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
     where private.is_credential_name(a.attname) $$,
  'no column of any schema is named for a lawyer''s credential: a password, a seed, a certificate, a private key'
);

select * from finish();
