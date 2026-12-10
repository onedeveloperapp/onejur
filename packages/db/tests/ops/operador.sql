-- The fence of the operator, generated from the catalog (docs/PLANO.md 4.2 and F1): every function of admin is a
-- definer that asks private.operator_ok() first, is executable by the role operator alone, and refuses an operator
-- whose session did not use the second factor. A new admin function cannot forget it.
select plan(4);

select tests.operator();

create temp table admin_functions as
select p.oid, p.proname as name, p.prosecdef as definer, p.prosrc as body,
       (select string_agg(format('null::%s', format_type(a.type, null)), ', ' order by a.n)
          from unnest(p.proargtypes::oid[]) with ordinality as a(type, n)) as nulls
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'admin';
grant select on admin_functions to public;
create temp table admin_refusals (name text, refused boolean);
grant all on admin_refusals to public;

select ok((select count(*) from admin_functions) > 0, 'the catalog has functions of admin to check');

select is_empty(
  $$ select f.name || ' ' || r.rolname from admin_functions f
     cross join pg_roles r
     where r.rolname in ('anon', 'authenticated', 'app_server', 'app_worker')
       and has_function_privilege(r.rolname, f.oid, 'execute') $$,
  'no role but operator executes a function of admin'
);

select is_empty(
  $$ select name from admin_functions where not definer or position('private.operator_ok()' in body) = 0 $$,
  'every function of admin is a definer that asks private.operator_ok()'
);

-- An operator at aal1, in the role operator: each function is called with nulls and must refuse.
select tests.as_operator('aal1');
do $$
declare
  f record;
  refused boolean;
begin
  for f in select name, nulls from admin_functions loop
    begin
      execute format('select * from admin.%I(%s)', f.name, coalesce(f.nulls, ''));
      refused := false;
    exception when insufficient_privilege then
      refused := true;
    end;
    insert into admin_refusals values (f.name, refused);
  end loop;
end
$$;
select tests.sign_out();
select is_empty(
  $$ select name from admin_refusals where not refused $$,
  'an operator at aal1 is refused by every function of admin'
);

select * from finish();
