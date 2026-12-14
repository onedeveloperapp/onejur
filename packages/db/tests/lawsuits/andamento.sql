-- The course of each lawsuit (docs/PLANO.md F6; parity TB-061), with two firms: a lawsuit with a number is read when its
-- day comes; each movement is kept once by the source's own id, counted unseen until a person says they saw it; a
-- lawsuit in secret shows nothing; a reading that keeps failing calls a person; TJGO's Projudi is read at night; a
-- person asks a reading of their firm's lawsuit only.
select plan(12);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('lawsuit', id);

select is(worker.course_target(tests.id('lawsuit')) ->> 'cnj', '00000018820998090001', 'a lawsuit never read is due');
select is(worker.course_saved(tests.id('lawsuit'), 'projudi', '{"found": true, "proceeding": {"status": "Em andamento",
  "secret": false}, "movements": [{"id": "m1", "at": "2099-01-10T13:00:00Z", "title": "Distribuído por sorteio"},
  {"id": "m2", "at": "2099-01-12T13:00:00Z", "title": "Citação expedida"}]}'::jsonb, null), 2, 'each movement is kept');
select is(worker.course_saved(tests.id('lawsuit'), 'projudi', '{"found": true, "proceeding": {"secret": false},
  "movements": [{"id": "m1", "at": "2099-01-10T13:00:00Z", "title": "Distribuído por sorteio"}]}'::jsonb, null), 0,
  'once');
select is(worker.course_target(tests.id('lawsuit')), null, 'and the next reading waits for its day');
select is(extract(hour from (select next_at from lawsuits.course_reads where lawsuit_id = tests.id('lawsuit'))
  at time zone 'America/Sao_Paulo')::int not between 6 and 21, true, 'at night, for TJGO''s Projudi');

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.course_read_now(tests.id('lawsuit')) $$, 'P0002', 'lawsuit_not_found',
  'another firm asks nothing');
select is(api.movements_seen(tests.id('lawsuit')), 0, 'nor sees another firm''s movements');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.course_read_now(tests.id('lawsuit')) $$, 'the firm asks a reading now');
select is(api.movements_seen(tests.id('lawsuit')), 2, 'and says it saw the movements');
select tests.sign_out();

select is(worker.course_saved(tests.id('lawsuit'), 'projudi', '{"found": true, "proceeding": {"secret": true},
  "movements": [{"id": "m9", "at": "2099-02-01T13:00:00Z", "title": "Decisão"}]}'::jsonb, null), 0,
  'a lawsuit in secret shows nothing');
select worker.course_saved(tests.id('lawsuit'), 'projudi', null, 'source_unavailable');
select worker.course_saved(tests.id('lawsuit'), 'projudi', null, 'source_unavailable');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.course_stuck'), 0, 'two failures call nobody');
select worker.course_saved(tests.id('lawsuit'), 'projudi', null, 'source_unavailable');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.course_stuck'
            and subject_id = tests.id('lawsuit')::text), 1, 'three call a person');

select * from finish();
