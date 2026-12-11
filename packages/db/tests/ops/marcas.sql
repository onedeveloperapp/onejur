-- The marks (docs/PLANO.md 4.2 and 4.4; E8), with two firms: what moves them, the fold, the private channel, the
-- platform's revision and the worker's beat.
select plan(17);

select tests.two_firms();

select tests.sign_in(tests.id('person_a'));
select is((live.my_marks() -> 'firm' ->> 'equipe')::int, 1, 'A: the statement that added the owner moved the team mark once');
select is((live.my_marks() -> 'firm' ->> 'configuracao')::int, 1, 'A: the statement that created the firm moved its configuration mark');
select tests.sign_out();

insert into core.memberships (org_id, user_id, firm_function)
select tests.id('firm_a'), tests.person('membro.' || g), 'advogado' from generate_series(1, 3) as g;
select tests.sign_in(tests.id('person_a'));
select is((live.my_marks() -> 'firm' ->> 'equipe')::int, 2, 'A: one statement of three rows moves the mark once more');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((live.my_marks() -> 'firm' ->> 'equipe')::int, 1, 'B: firm A''s writes do not move B''s mark');
select tests.sign_out();

select is((select count(*)::int from ops.dirty_firms where org_id = tests.id('firm_a')), 1, 'firm A is dirty');
select is(worker.fold_marks(), 2, 'the fold folds the two dirty firms');
select is((select count(*)::int from ops.mark_log), 0, 'the log is empty after the fold');
select tests.sign_in(tests.id('person_a'));
select is((live.my_marks() -> 'firm' ->> 'equipe')::int, 2, 'A: the revision is the same after the fold; it never goes back');
select tests.sign_out();

select is(
  (select count(*)::int from realtime.messages where topic = 'firm:' || tests.id('firm_a') and event = 'marks' and private),
  1,
  'the fold told firm A''s private channel'
);
select ok(
  (select payload -> 'firm' ? 'equipe' from realtime.messages where topic = 'firm:' || tests.id('firm_a')),
  'with the topics that moved'
);

select tests.sign_in(tests.id('person_a'));
select set_config('realtime.topic', 'firm:' || tests.id('firm_a'), true);
-- The policy decides whether a session may join a channel (realtime.topic()); Realtime itself delivers by topic.
select ok((select count(*) from realtime.messages) > 0, 'A may join its firm''s channel');
select set_config('realtime.topic', 'firm:' || tests.id('firm_b'), true);
select is((select count(*)::int from realtime.messages), 0, 'A may not join firm B''s channel');
select tests.sign_out();

update core.firms set name = 'Escritório de Teste A2' where id = tests.id('firm_a');
select is((select count(*)::int from ops.dirty_firms where org_id = tests.id('firm_a')), 1, 'a write after the fold marks the firm dirty again');
select tests.sign_in(tests.id('person_a'));
-- Three: the firm, the team's step of its setup done once others joined (core.firm_setup), and the name.
select is((live.my_marks() -> 'firm' ->> 'configuracao')::int, 3, 'A: the configuration mark moved');
select tests.sign_out();

select set_config('tests.platform_before', (select rev::text from ops.platform_rev), true);
insert into ref.settings (key, value) values ('marcas_teste', '1');
select is((select rev from ops.platform_rev), current_setting('tests.platform_before')::bigint + 1, 'reference data moves the platform''s revision');

select tests.sign_in(tests.id('person_a'));
select is((live.my_marks() ->> 'worker_late')::boolean, true, 'with no beat, the worker is late');
select tests.sign_out();
insert into ops.worker_beats (process) values ('worker');
select tests.sign_in(tests.id('person_a'));
select is((live.my_marks() ->> 'worker_late')::boolean, false, 'with a fresh beat, it is not');

select * from finish();
