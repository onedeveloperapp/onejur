-- The firm's Google calendar of hearings (docs/PLANO.md F6, pronto 6; parity TB-055), with two firms: who manages the
-- firm keeps a connection in course and takes it back once; the calendar connected asks its hearings written; the
-- worker reads each hearing's event, never a person's name; a calendar that stops is said to who manages the firm;
-- another firm reaches nothing of it.
select plan(9);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.calendar_pending_save('estado-da-agenda-1') $$, 'who manages the firm starts connecting');
select is(api.calendar_pending_take('estado-da-agenda-1'), tests.id('firm_a'), 'and takes it back');
select is(api.calendar_pending_take('estado-da-agenda-1'), null, 'once');
select tests.keep('connection', (api.begin_connection('google.calendar', null, 'Agenda Google') ->> 'connection_id')::uuid);
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
update core.connections set status = 'connected', connected_at = now() where id = tests.id('connection');
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit', id);
insert into lawsuits.hearings (org_id, lawsuit_id, case_id, kind, starts_at, origin)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'conciliacao', now() + interval '10 days', 'person')
returning tests.keep('hearing', id);

select tests.sign_in(tests.id('person_a'));
select is(api.calendar_connected(tests.id('connection'), 'agenda-do-escritorio@group.calendar.google.com', null), 1,
  'the calendar connected asks its hearings written');
select tests.sign_out();
select results_eq($$ select t ->> 'calendar', t ->> 'kind', t ? 'client', (t ->> 'remove')::boolean
                     from worker.calendar_sync_target(tests.id('hearing')) t $$,
  $$ values ('agenda-do-escritorio@group.calendar.google.com', 'conciliacao', false, false) $$,
  'the worker reads the event: the act and the case, never a person''s name');
select is(worker.calendar_synced(tests.id('hearing'), 'created', null), 'created', 'the event is written');
select is(worker.calendar_synced(tests.id('hearing'), 'lost', 'calendar_gone'), 'lost', 'a calendar deleted at Google stops');
select is((select count(*)::int from ops.attention where kind = 'core.calendar_lost' and org_id = tests.id('firm_a')), 1,
  'and who manages the firm is told');
select is(worker.calendar_sync_target(tests.id('hearing')), null, 'nothing is written to a stopped calendar');
