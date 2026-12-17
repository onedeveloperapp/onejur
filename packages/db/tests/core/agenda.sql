-- The Agenda of each person (docs/PLANO.md F7; parity TR-040 to TR-046), with two firms: the days on screen hold the
-- firm's own deadlines, hearings and publications with who answers for each, never another firm's; a range past two
-- months is refused; who reads the whole firm in the e-mail; the e-mail of the morning stopped and started, reserved
-- once per person and day, skipped with nothing, recorded as skipped past its window, written with a stop link of its
-- own that stops it in one click; the calendar link kept as its hash, ended by a new one and by leaving the firm; the
-- list of hearings with the publications that owe one, the hearing saved for one keeping it; the lawsuits searched.
select plan(35);

select tests.two_firms();
select tests.keep('person_c', tests.person('caio.agenda'));
select tests.keep('person_d', tests.person('dora.agenda'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
select tests.member(tests.id('firm_a'), tests.id('person_d'), 'atendimento');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_b'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "João de Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_a', id);
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_b'), tests.id('case_b'), '00000027320998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_b', id);
insert into lawsuits.lawyers (lawsuit_id, org_id, user_id)
values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('person_c'));

insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
  confirmed_on, count)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'Réplica de Maria Teste', 15, 'day',
  current_date - 10, 'person', 'open', current_date + 1, current_date + 1,
  jsonb_build_object('startsOn', (current_date - 9)::text, 'skipped', '[]'::jsonb))
returning tests.keep('deadline_a', id);
insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, title, days, trigger, start_on, origin, status, due_on,
  confirmed_on)
values (tests.id('firm_b'), tests.id('lawsuit_b'), tests.id('case_b'), 'Contestação', 15, 'day', current_date - 10,
  'person', 'open', current_date + 1, current_date + 1);
insert into lawsuits.publications (org_id, hash, court, cnj, available_on, kind, body, lawsuit_id, case_id, read_status,
  category, triaged_by)
values (tests.id('firm_a'), 'hash-agenda', 'TJGO', '00000018820998090001', current_date, 'Intimação',
  'Designo audiência de conciliação.', tests.id('lawsuit_a'), tests.id('case_a'), 'read', 'audiencia', 'platform')
returning tests.keep('pub_a', id);

-- The days on screen, of the reader's firm only.
select tests.sign_in(tests.id('person_c'));
select is(jsonb_array_length(api.agenda_range(current_date, current_date + 30) -> 'deadlines'), 1,
  'the days on screen hold the firm''s own deadline, never another firm''s');
select is((api.agenda_range(current_date, current_date + 30) -> 'deadlines' -> 0 -> 'people') ->> 0,
  tests.id('person_c')::text, 'the deadline is of the lawsuit''s lawyer');
select is(jsonb_array_length(api.agenda_range(current_date, current_date + 30) -> 'publications'), 1,
  'and the publication on the day the DJEN made it available');
select throws_ok($$ select api.agenda_range(current_date, current_date + 90) $$, '22023', 'invalid_range',
  'a range past two months is refused');
select results_eq($$ select (api.agenda_me() -> 'me' ->> 'whole_firm')::boolean,
                            (api.agenda_me() -> 'me' ->> 'morning_email')::boolean,
                            (api.agenda_me() -> 'me' ->> 'writes')::boolean $$,
  $$ values (false, true, true) $$, 'a lawyer reads their own in the e-mail, which goes until stopped, and writes');
select is(jsonb_array_length(api.agenda_me() -> 'morning' -> 'deadlines'), 1,
  'what the e-mail of this morning would say is read with who looks');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select is((api.agenda_me() -> 'me' ->> 'whole_firm')::boolean, true, 'a sócio reads the whole firm');
select tests.sign_out();
select tests.sign_in(tests.id('person_d'));
select is((api.agenda_me() -> 'me' ->> 'writes')::boolean, false, 'the attendance reads, and writes no deadline');
select is(api.agenda_lawsuits('1'), '[]'::jsonb, 'nor searches the lawsuits to write one for');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.agenda_range(current_date, current_date + 30) -> 'publications'), 0,
  'another firm sees none of the publications');
select tests.sign_out();

-- The e-mail of the morning, stopped and started by the person.
select tests.sign_in(tests.id('person_c'));
select lives_ok($$ select api.agenda_morning_email(false) $$, 'the person stops their e-mail of the morning');
select tests.sign_out();
select is((select morning_email from core.person_settings where user_id = tests.id('person_c')), false,
  'and it is kept as stopped');
select is((select count(*)::int from ops.audit_events where action = 'core.morning_email_set'
            and entity_id = tests.id('person_c')::text), 1, 'on the record');

-- Reserved once per person and day, by the worker.
select tests.as_worker();
select ok(not exists (select 1 from jsonb_array_elements(worker.morning_email_owed(current_date, 50)) f,
                      jsonb_array_elements(f -> 'people') p
                      where p ->> 'user_id' = tests.id('person_c')::text),
  'who stopped it is owed nothing');
select ok(exists (select 1 from jsonb_array_elements(worker.morning_email_owed(current_date, 50)) f,
                  jsonb_array_elements(f -> 'people') p
                  where p ->> 'user_id' = tests.id('person_a')::text and (p ->> 'whole_firm')::boolean),
  'a sócio is owed the whole firm''s');
select is(worker.morning_email_reserve(tests.id('firm_a'), tests.id('person_a'), current_date, 2), 'queued',
  'a person with something to read has the day''s e-mail reserved and queued');
select is(worker.morning_email_reserve(tests.id('firm_a'), tests.id('person_a'), current_date, 2), 'already',
  'once per person and day');
select is(worker.morning_email_reserve(tests.id('firm_a'), tests.id('person_d'), current_date, 0), 'nothing',
  'with nothing to say, the day is kept as skipped');
select tests.sign_out();
select is((select count(*)::int from ops.jobs j join ops.outbound_notices n on j.key = n.id::text
            where j.kind = 'ops.email_send' and n.kind = 'work.morning_email' and n.recipient = tests.id('person_a')::text),
  1, 'the e-mail waits for its send');
select is((select state from ops.outbound_notices where kind = 'work.morning_email'
            and recipient = tests.id('person_d')::text), 'skipped', 'the one with nothing is skipped');
select is(worker.morning_email_skip(current_date), 1, 'past the window, who was still owed is recorded as skipped');

-- Written with a stop link of its own, which stops it in one click.
select set_config('test.read', worker.morning_email_read(
  (select id from ops.outbound_notices where kind = 'work.morning_email' and recipient = tests.id('person_a')::text))::text,
  true);
select results_eq($$ select current_setting('test.read')::jsonb ->> 'email',
                            jsonb_array_length(current_setting('test.read')::jsonb -> 'items' -> 'deadlines') $$,
  $$ values ('pessoa.a@exemplo.test', 1) $$, 'the e-mail is written from what the database holds at its send');
select set_config('role', 'app_server', true);
select is(api.morning_email_stop(current_setting('test.read')::jsonb ->> 'stop_token'), 'stopped',
  'its link stops the e-mail of the morning in one click');
select is(api.morning_email_stop(current_setting('test.read')::jsonb ->> 'stop_token'), 'already',
  'and says so when pressed again');
select tests.sign_out();

-- The calendar link: only its hash, ended by a new one and by leaving the firm.
select tests.sign_in(tests.id('person_c'));
select set_config('test.first', api.agenda_link_start(), true);
select set_config('test.second', api.agenda_link_start(), true);
select tests.sign_out();
select is((select count(*)::int from core.access_links
            where token_hash = sha256(convert_to(current_setting('test.second'), 'UTF8')) and revoked_at is null), 1,
  'the calendar link is kept as the hash of its token');
select set_config('role', 'app_server', true);
select is(api.agenda_feed(current_setting('test.first')), null::jsonb, 'a link replaced stops answering');
select is(api.agenda_feed(current_setting('test.second')) ->> 'user_id', tests.id('person_c')::text,
  'the new one answers the person''s agenda');
select tests.sign_out();
delete from core.memberships where org_id = tests.id('firm_a') and user_id = tests.id('person_c');
select set_config('role', 'app_server', true);
select is(api.agenda_feed(current_setting('test.second')), null::jsonb, 'and it ends when the person leaves the firm');
select tests.sign_out();

-- The list of hearings, with the publications that owe one.
select set_config('test.case_number', (select number::text from cases.cases where id = tests.id('case_a')), true);
select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.agenda_hearings('proximas', 0) -> 'owing'), 1,
  'a publication triaged as a hearing owes one');
select ok(api.agenda_hearings('proximas', 0) -> 'owing' -> 0 ? 'lawsuit_id', 'with its lawsuit, to write it for');
select lives_ok($$ select api.hearing_save(tests.id('lawsuit_a'), null, jsonb_build_object('kind', 'conciliacao',
  'day', (current_date + 5)::text, 'time', '14:00', 'mode', 'presencial', 'place', 'Fórum de Anápolis',
  'publication', tests.id('pub_a'))) $$, 'the hearing is written for the publication');
select results_eq($$ select jsonb_array_length(api.agenda_hearings('proximas', 0) -> 'owing'),
                            (api.agenda_hearings('proximas', 0) -> 'counts' ->> 'proximas')::int $$,
  $$ values (0, 1) $$, 'which then owes nothing, and the hearing is listed among the next');
select ok(api.agenda_hearings('proximas', 0) -> 'rows' -> 0 ? 'unnotified',
  'each hearing ahead says whether its notice cannot reach the client');
select is(jsonb_array_length(api.agenda_lawsuits(current_setting('test.case_number'))), 1,
  'the lawsuits are searched by the case''s number');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((api.agenda_hearings('proximas', 0) -> 'counts' ->> 'proximas')::int, 0,
  'another firm counts none of the hearings');
select tests.sign_out();

select * from finish();
