-- The names of the frame (docs/PLANO.md 4.6), with two firms: each person reads their own firm's name and their own,
-- never the other firm's; a person whose second factor is due reads no firm, and one with no firm reads only their name.
select plan(6);

select tests.two_firms();
select tests.keep('guarded_a', tests.person('protegida.a', true));
select tests.member(tests.id('firm_a'), tests.id('guarded_a'), 'controladoria');
select tests.keep('loose', tests.person('sem.escritorio'));

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select firm_name, person_name from api.my_frame() $$,
  $$ values ('Escritório de Teste A', 'Pessoa A') $$,
  'A: reads firm A and their own name'
);

select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select firm_name, person_name from api.my_frame() $$,
  $$ values ('Escritório de Teste B', 'Pessoa B') $$,
  'B: reads firm B and their own name, never A'
);

select tests.sign_out();
select tests.sign_in(tests.id('guarded_a'), 'aal1');
select is((select firm_name from api.my_frame()), null, 'second factor due: reads no firm');
select tests.sign_out();
select tests.sign_in(tests.id('guarded_a'), 'aal2');
select is((select firm_name from api.my_frame()), 'Escritório de Teste A', 'second factor used: reads firm A');

select tests.sign_out();
select tests.sign_in(tests.id('loose'));
select is((select firm_name from api.my_frame()), null, 'no firm yet: reads no firm');
select is((select person_name from api.my_frame()), 'Sem Escritorio', 'no firm yet: reads their own name');

select * from finish();
