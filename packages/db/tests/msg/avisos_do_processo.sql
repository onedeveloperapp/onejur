-- The process notices to clients (docs/PLANO.md F4, pronto 4; parity AT-058; D55), with two firms: a refused document
-- is owed to the case's people, its second word later; out of the 24 hours a client's message opens, a number of
-- WhatsApp Web (the simulator stands for it) waits until who manages the firm accepts the risk, which a lawyer cannot;
-- then the notice goes as OneJur's message in the person's conversation, reserved once, and stands as its message does;
-- a family's phone is told once and a minor never; the hours and the daily ceiling hold it; SAIR stops it; nothing
-- crosses firms; the client stops the notices on their link and takes them back, and a person of the firm stops them for
-- a client who asked.
select plan(31);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('number_a', api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a') and role = 'author'));
update core.people set phone = '62999990001', uf = 'GO' where id = tests.id('maria');
update ref.settings set value = '{"daily_max": 300, "from_hour": 0, "until_hour": 24, "again_days": 7}'::jsonb
where key = 'notices';
insert into cases.needs (org_id, case_id, party_id, key, name, kind, state, reason)
values (tests.id('firm_a'), tests.id('case_a'), null, 'rg', null, 'identity', 'refused', 'a foto está cortada');
select tests.keep('need', (select id from cases.needs where case_id = tests.id('case_a') and key = 'rg'));

-- ---------- What the case owes ----------

select results_eq($$ select kind, person_id, wa_id, due_at > now() + interval '6 days'
                     from private.notice_candidates(tests.id('case_a')) order by kind $$,
  $$ values ('notice.document_again', tests.id('maria'), '5562999990001', true),
            ('notice.document_refused', tests.id('maria'), '5562999990001', false) $$,
  'a refused document is owed to the client at once, and its second word in a week');
select is(private.notice_blocker(tests.id('firm_a'), '5562999990001'), 'risk_not_accepted',
  'out of the 24 hours, WhatsApp Web waits for the firm to accept its risk');
select is(private.notice_blocker(tests.id('firm_b'), '5562999990001'), 'no_number', 'a firm with no number tells nobody');
select is(private.notice_blocker(tests.id('firm_a'), null), 'no_phone', 'a person with no WhatsApp is told nothing');
select is(jsonb_array_length(worker.client_notice_target(tests.id('case_a')) -> 'items'), 0, 'nothing goes while it waits');
select tests.sign_in(tests.id('person_a'));
select is(api.case_notices(tests.id('case_a')) #>> '{due,0,blocker}', 'risk_not_accepted', 'the case page says what holds it');
select tests.sign_out();

-- ---------- The risk of WhatsApp Web ----------

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.web_risk_accept(true) $$, '42501', 'not_allowed', 'a lawyer does not accept the risk');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.web_risk_accept(true), true, 'who manages the firm accepts it');
select ok(api.whatsapp_view() -> 'web_risk' ->> 'accepted_at' is not null, 'and the firm reads who and when');
select tests.sign_out();
select is(private.notice_blocker(tests.id('firm_a'), '5562999990001'), null, 'then the notice may go out of the 24 hours');
select is(private.notice_blocker(tests.id('firm_b'), '5562999990001'), 'no_number', 'another firm''s acceptance is not its own');

-- ---------- Written and sent ----------

select results_eq($$ select x ->> 'kind', x ->> 'first_name'
                     from jsonb_array_elements(worker.client_notice_target(tests.id('case_a')) -> 'items') x $$,
  $$ values ('notice.document_refused', 'Maria') $$, 'the notice due now goes, with the words it needs');
select ok((worker.client_notice_target(tests.id('case_a')) ->> 'later')::timestamptz > now() + interval '6 days',
  'and the case wakes for its second word');
select is(worker.client_notice_write(tests.id('case_a'), jsonb_build_array(jsonb_build_object(
  'kind', 'notice.document_refused', 'occurrence', (select occurrence from private.notice_candidates(tests.id('case_a'))
                                                    where kind = 'notice.document_refused'),
  'person_id', tests.id('maria'), 'body', 'Olá, Maria. Aviso de teste.')), now() + interval '7 days'), 1,
  'it is written to the outbox');
select tests.keep('notice_msg', (select id from msg.messages where notice_id is not null));
select results_eq($$ select m.author, m.state, c.person_id, c.unread, c.wa_id from msg.messages m
                     join msg.conversations c on c.id = m.conversation_id where m.id = tests.id('notice_msg') $$,
  $$ values ('onejur', 'queued', tests.id('maria'), 0, '5562999990001') $$,
  'as OneJur''s message in the person''s conversation, never unread');
select is((select count(*)::int from ops.jobs where kind = 'msg.send' and key = tests.id('notice_msg')::text), 1,
  'the worker sends it');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.document_refused'),
  0, 'and it is owed no more');
select worker.message_send_claim(tests.id('notice_msg'));
select worker.message_sent(tests.id('notice_msg'), 'sent', 'wamid.N1', null);
select is((select state from ops.outbound_notices where kind = 'notice.document_refused'), 'sent',
  'the notice stands as its message');

-- ---------- A family, the hours, the ceiling, SAIR ----------

insert into core.people (org_id, full_name, birth_date) values (tests.id('firm_a'), 'Joana Silva Teste', '2016-05-01');
insert into cases.parties (case_id, org_id, person_id, role, position)
select tests.id('case_a'), tests.id('firm_a'), id, 'author', 1 from core.people where full_name = 'Joana Silva Teste';
update cases.needs set state = 'accepted', reason = null where case_id = tests.id('case_a');
select results_eq($$ select kind, person_id from private.notice_candidates(tests.id('case_a')) $$,
  $$ values ('notice.case_received', tests.id('maria')) $$,
  'every document in is owed once to the adult, never to a minor with no guardian in the case');
insert into cases.parties (case_id, org_id, person_id, role, guardian_of, position)
select tests.id('case_a'), tests.id('firm_a'), tests.id('maria'), 'guardian', a.id, 2
from cases.parties a join core.people p on p.id = a.person_id where p.full_name = 'Joana Silva Teste';
select is((select count(*)::int from private.notice_candidates(tests.id('case_a'))), 1,
  'the guardian''s phone is told once for the family');
update ref.settings set value = '{"daily_max": 1, "from_hour": 0, "until_hour": 24, "again_days": 7}'::jsonb
where key = 'notices';
select ok(private.notice_quota_at(tests.id('firm_a')) > now() + interval '23 hours', 'the daily ceiling holds the next one');
select is(jsonb_array_length(worker.client_notice_target(tests.id('case_a')) -> 'items'), 0, 'which waits for it');
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.S',
  'kind', 'text', 'body', 'SAIR')));
select is(private.notice_blocker(tests.id('firm_a'), '5562999990001'), 'stopped', 'SAIR stops the notices');

-- ---------- Stopped on the link, or by the firm ----------

select set_config('app.actor', '', true);
select tests.sign_in(tests.id('person_a'));
select set_config('tests.link', api.client_link_make(tests.id('case_a'))::text, false);
select tests.sign_out();
select is(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) #>> '{notices,stopped}', 'true',
  'the link says the notices are stopped');
select is(api.link_notices(current_setting('tests.link')::jsonb ->> 'token', false), false,
  'the client takes them back on the link');
select is((select count(*)::int from msg.stops where org_id = tests.id('firm_a')), 0, 'and every stop of the WhatsApp goes');
select is(api.link_notices(current_setting('tests.link')::jsonb ->> 'token', true), true, 'the client stops them on the link');
select is((select source from msg.stops where org_id = tests.id('firm_a')), 'link', 'recorded as the client''s');
select tests.sign_in(tests.id('person_c'));
select is(api.notices_stop(tests.id('case_a'), tests.id('maria'), false), false,
  'a person of the firm takes them back for a client who asked');
select is(api.case_notices(tests.id('case_a')) #>> '{people,0,stopped}', null, 'and the case page says the person is told');
select tests.sign_out();

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.case_notices(tests.id('case_a')), null, 'another firm reads nothing of a case''s notices');
select tests.sign_out();

select * from finish();
