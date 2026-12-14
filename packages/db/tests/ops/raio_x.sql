-- The X-ray of an OAB registration (docs/PLANO.md F6; parity TB-035): asked and read by the operator at aal2 alone;
-- the worker keeps its counts, never a text; a registration that is not one is refused.
select plan(6);

select tests.two_firms();
select tests.operator();
create temp table kept (k text primary key, v text);
grant select, insert on kept to public;

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.xray_ask('GO', '12345', 7) $$, '42501', null, 'a person of a firm asks no X-ray');
select tests.sign_out();
select tests.as_operator();
select throws_ok($$ select admin.xray_ask('GOIAS', '12345', 7) $$, '22023', 'xray_invalid', 'a registration that is not one');
insert into kept select 'id', admin.xray_ask('go', '12.345', 7)::text;
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'lawsuits.djen_xray'), 1, 'the worker reads it');
select is(worker.xray_target((select v::uuid from kept)) ->> 'uf', 'GO', 'for the registration asked');
select is(worker.xray_saved((select v::uuid from kept), '{"communications": 3, "lawsuits": 2}'::jsonb, null), 'read',
  'its counts are kept');
select tests.as_operator();
insert into kept select 'read', admin.xray_read((select v::uuid from kept where k = 'id'))::text;
select tests.sign_out();
select is((select (v::jsonb -> 'counts' ->> 'lawsuits') from kept where k = 'read'), '2', 'and read by the operator');

select * from finish();
