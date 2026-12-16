-- The courts' reference (docs/PLANO.md F6; parity TB-002 to TB-010, TB-013, TB-014): the platform's rows are seeded as
-- they were read; a screen system never turns a way on before the court's rules were read, never offers OneJur's
-- browser where the login asks the certificate (TB-A10); and nobody of a firm reads or writes the tables directly.
select plan(10);

select results_eq($$ select (select count(*) from ref.court_systems)::int, (select count(*) from ref.court_units)::int,
                            (select count(*) from ref.forum_areas)::int, (select count(*) from ref.calendar_days)::int,
                            (select count(*) from ref.deadline_acts)::int, (select count(*) from ref.oral_argument_rules)::int,
                            (select count(*) from ref.screen_systems)::int, (select count(*) from ref.psc_providers)::int $$,
  $$ values (90, 5070, 287, 1410, 15, 13, 4, 8) $$, 'the platform''s rows are seeded');
select is((select system from ref.court_systems where court = 'TJGO' and kind = 'juizado'), 'projudi',
  'the TJGO takes new small-claims lawsuits on the Projudi');
select is((select count(*)::int from ref.court_systems where confirmed), 0, 'and no row is said confirmed before a person did');
select is((select ways from ref.screen_systems where key = 'pje-tjrj'), array['extension']::text[],
  'the PJe of the TJRJ is only the extension''s');
select throws_ok($$ update ref.screen_systems set ways = array['browser', 'extension'] where key = 'pje-tjrj' $$, '23514',
  null, 'OneJur''s browser is never offered where the login asks the certificate');
select throws_ok($$ insert into ref.screen_systems (key, court, system, name, host, login_kind, ways)
                    values ('esaj-tjal', 'TJAL', 'esaj', 'e-SAJ do TJAL', 'www2.tjal.jus.br', 'password_app', array['extension']) $$,
  '23514', null, 'no way is turned on before the court''s written rules were read');
select is((select code from ref.cnj_codes where kind = 'class' and use_key = 'juizado'), 436,
  'the class of a small-claims lawsuit is a code of the CNJ''s tables');
select is((select count(*)::int from ref.calendar_days where kind = 'suspended' and label ilike '%prorrog%'), 0,
  'an outage whose act extends the terms ending on it is a partial day, never a suspension (CPC, art. 224, § 1º)');

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select count(*) from ref.court_systems $$, '42501', null, 'a member reads no table of the reference');
select throws_ok($$ update ref.deadline_acts set days = 1 $$, '42501', null, 'nor writes one');
select tests.sign_out();
