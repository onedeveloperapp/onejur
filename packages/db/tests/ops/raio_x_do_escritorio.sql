-- The areas OneJur proposes in the firm's setup from the DJEN (docs/PLANO.md F6; parity TB-035), with two firms: a
-- person of a firm still to say its areas gives their registration and OneJur reads the DJEN of the last 30 days for
-- it, for that firm; the worker keeps the counts and the areas they tell, which the firm alone reads; a firm that
-- already chose its own areas is never read; the operator's X-ray keeps no areas.
select plan(10);

select tests.two_firms();
select tests.operator();
create temp table kept (k text primary key, v text);
grant select, insert on kept to public;

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.add_bar_registration('GO', '12345') $$, 'a person gives their registration at the bar');
select tests.sign_out();
insert into kept select 'firm_xray', id::text from ops.djen_xrays where org_id = tests.id('firm_a');
select results_eq($$ select uf, number, days from ops.djen_xrays where org_id = tests.id('firm_a') $$,
  $$ values ('GO'::text, '12345'::text, 30) $$, 'OneJur reads the DJEN of the last 30 days for it, for the firm');
select is((select org_id from ops.jobs where kind = 'lawsuits.djen_xray'), tests.id('firm_a'), 'as the firm''s work');
select ok((worker.xray_target((select v::uuid from kept)) ->> 'firm')::boolean, 'the worker proposes its areas');
select is(worker.xray_saved((select v::uuid from kept), '{"communications": 9, "lawsuits": 7}'::jsonb, null,
  '[{"area": "familia", "lawsuits": 5, "share": 71, "proposed": true},
    {"area": "consumidor", "lawsuits": 2, "share": 29, "proposed": true}]'::jsonb), 'read', 'which are kept with the counts');

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select x ->> 'state', (x ->> 'lawsuits')::int, x -> 'areas' -> 0 ->> 'area'
                     from jsonb_array_elements(api.firm_xray()) x $$,
  $$ values ('read'::text, 7, 'familia'::text) $$, 'the firm reads what OneJur read, counts and areas only');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.firm_xray(), '[]'::jsonb, 'another firm reads nothing of it');
select tests.sign_out();

insert into core.firm_areas (org_id, name, law_area, source) values (tests.id('firm_a'), 'Família', 'familia', 'xray');
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.add_bar_registration('SP', '54321', 'suplementar') $$, 'another registration given');
select is(api.firm_xray_ask(), 0, 'a firm that already said its areas is never read again');
select tests.sign_out();

select tests.as_operator();
insert into kept select 'operator', admin.xray_ask('RJ', '777', 7)::text;
select tests.sign_out();
select worker.xray_saved((select v::uuid from kept where k = 'operator'), '{"lawsuits": 1}'::jsonb, null,
  '[{"area": "civel", "lawsuits": 1, "share": 100, "proposed": false}]'::jsonb);
select is((select areas from ops.djen_xrays where id = (select v::uuid from kept where k = 'operator')), null,
  'the operator''s X-ray keeps no areas');

select * from finish();
