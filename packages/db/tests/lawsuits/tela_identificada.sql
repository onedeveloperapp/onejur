-- A court's screen system OneJur registers by itself on identifying it in a lawsuit (the user for the owner,
-- 2026-12-18), with two firms: in the pattern of the Projudi of TJBA, with the address of the court's publications and
-- how the lawyer signs in, its ways on before the court's written rules are read (the owner's word of the same day,
-- 0158), OneJur's browser and the extension where the login is a password, the extension alone where it is the
-- certificate; a row already there is never changed, a system with no address or 'outro' gets none; the operator who
-- saves it gives the rule read; and the case of one firm says its ways to its own people alone.
select plan(18);

select is((select count(*)::int from ref.screen_systems where court in ('TJPR', 'TJMA', 'TRF1')), 0,
  'the Projudi of TJPR, the PJe of TJMA and of TRF1 have no screen yet');

select tests.two_firms();
select tests.operator();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person'),
  (tests.id('firm_b'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJPR', 'juizado', 'Curitiba', 'plan', 'planned', now())
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('person_a'));
select private.lawsuit_derive(tests.id('lawsuit_a'));

select results_eq($$ select key, name, host, login_kind, start_path, found_at is not null
                     from ref.screen_systems where court = 'TJPR' $$,
  $$ values ('projudi-tjpr', 'Projudi do TJPR', 'projudi.tjpr.jus.br', 'password_email', '/projudi/', true) $$,
  'a lawsuit in the Projudi of TJPR registers its screen, with the DJEN''s address, marked as OneJur''s');
select results_eq($$ select ways, rule_note, rule_read_on from ref.screen_systems where key = 'projudi-tjpr' $$,
  $$ values (array['browser', 'extension']::text[], null::text, null::date) $$,
  'OneJur''s browser and the extension on, before the court''s written rules were read');

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_b'), tests.id('case_b'), 'TJMA', 'comum', 'São Luís', 'plan', 'planned', now())
returning tests.keep('lawsuit_b', id);
select private.lawsuit_derive(tests.id('lawsuit_b'));
select results_eq($$ select key, login_kind, ways, start_path from ref.screen_systems where court = 'TJMA' $$,
  $$ values ('pje-tjma', 'certificate', array['extension']::text[], null::text) $$,
  'one in the PJe, where the lawyer signs in with the certificate, the extension alone');

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJRJ', 'comum', 'Niterói', 'plan', 'planned', now())
returning tests.keep('lawsuit_rj', id);
select private.lawsuit_derive(tests.id('lawsuit_rj'));
select results_eq($$ select ways, found_at is null from ref.screen_systems where key = 'eproc-tjrj' $$,
  $$ values ('{}'::text[], true) $$, 'a screen already there is never changed (the eproc of TJRJ keeps its ways off)');

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJRR', 'juizado', 'Boa Vista', 'plan', 'planned', now()),
       (tests.id('firm_a'), tests.id('case_a'), 'TJSE', 'comum', 'Aracaju', 'plan', 'planned', now());
select private.lawsuit_derive(l.id) from lawsuits.lawsuits l where l.court in ('TJRR', 'TJSE');
select is((select count(*)::int from ref.screen_systems where court in ('TJRR', 'TJSE')), 0,
  'a system with no address of the publications, or none the table names, gets no screen');

select private.screen_system_ensure('TRF1', 'pje');
select results_eq($$ select key, name, host from ref.screen_systems where court = 'TRF1' $$,
  $$ values ('pje-trf1', 'PJe do TRF1', 'pje1g.trf1.jus.br') $$, 'the key takes every court, the federal ones too');
select private.screen_system_ensure('TJPR', 'projudi');
select is((select count(*)::int from ref.screen_systems where court = 'TJPR'), 1, 'and a court''s system is registered once');

-- A lawsuit named before OneJur registered screens by itself gets its screen when its package starts. The case of
-- firm A has four lawsuits, so its TJPR one is picked by its id (their order is not fixed).
delete from ref.screen_systems where key = 'projudi-tjpr';
select private.package_start(tests.id('lawsuit_a'), true);
select is((select count(*)::int from ref.screen_systems where key = 'projudi-tjpr'), 1,
  'a package started for a lawsuit whose screen is missing registers it');

select tests.sign_in(tests.id('person_a'));
select is((select f from jsonb_array_elements(api.case_court(tests.id('case_a')) -> 'filing') f where f ->> 'lawsuit_id' = tests.id('lawsuit_a')::text) -> 'screen_ways', '["browser", "extension"]'::jsonb,
  'the firm''s case offers the ways of the screen OneJur registered');
select is((select f from jsonb_array_elements(api.case_court(tests.id('case_a')) -> 'filing') f where f ->> 'lawsuit_id' = tests.id('lawsuit_a')::text) -> 'screen_reading', 'true'::jsonb,
  'and says they were turned on before the court''s rules were read');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.case_court(tests.id('case_a')), null, 'and another firm reads nothing of it');
select is(api.case_court(tests.id('case_b')) -> 'filing' -> 0 -> 'screen_ways', '["extension"]'::jsonb,
  'while its own case offers the extension in the PJe of TJMA');
select tests.sign_out();

select throws_ok($$ update ref.screen_systems set found_at = null where key = 'projudi-tjpr' $$,
  '23514', null, 'a row OneJur did not register by itself still needs the rule read for its ways');
select tests.as_operator();
select throws_ok($$ select admin.screen_system_save('projudi-tjpr', array['browser', 'extension'], 'Lida', null, false) $$,
  '22023', 'ways_invalid', 'nor by the operator without the day they were read');
select lives_ok($$ select admin.screen_system_save('projudi-tjpr', array['browser', 'extension'],
  'Resolução do TJPR lida: nada proíbe o acesso automatizado.', '2026-12-18', false) $$,
  'the operator keeps them with the rule read');
select tests.sign_out();
select results_eq($$ select ways, found_at is null, rule_read_on from ref.screen_systems where key = 'projudi-tjpr' $$,
  $$ values (array['browser', 'extension']::text[], true, '2026-12-18'::date) $$,
  'and it is no longer among the ones whose rules are to read');
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select f -> 'screen_ways', f -> 'screen_reading'
                     from jsonb_array_elements(api.case_court(tests.id('case_a')) -> 'filing') f
                     where f ->> 'lawsuit_id' = tests.id('lawsuit_a')::text $$,
  $$ values ('["browser", "extension"]'::jsonb, 'false'::jsonb) $$,
  'and the case no longer says the rules were not read');
select tests.sign_out();

select * from finish();
