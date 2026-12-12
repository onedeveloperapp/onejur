-- The message for later (docs/PLANO.md F4; parity AT-050), with two firms: a person keeps a message to go at an
-- instant, from a minute to thirty days ahead; the job runs at that instant; at its time it goes as a message sent by
-- hand would (the outbox, the conversation becoming its author's), or waits for its author with why (the 24-hour
-- window closed), who sets it aside; its author alone calls it off; nothing crosses firms.
select plan(14);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'atendimento');
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select set_config('app.actor', '', true);
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text', 'body', 'Oi')));
select tests.keep('conv', (select id from msg.conversations));
delete from ops.jobs;

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.message_schedule(tests.id('conv'), 'Oi', now()) $$, '22023', 'schedule_when',
  'not before a minute ahead');
select throws_ok($$ select api.message_schedule(tests.id('conv'), 'Oi', now() + interval '31 days') $$, '22023',
  'schedule_when', 'nor after thirty days');
select tests.keep('first', api.message_schedule(tests.id('conv'), 'Amanhã cedo eu confirmo o horário.',
  now() + interval '1 hour'));
select is((api.conversation_thread(tests.id('conv')) #>> '{scheduled,0,mine}')::boolean, true,
  'the conversation shows it, as the reader''s');
select tests.sign_out();
select is((select run_at = now() + interval '1 hour' from ops.jobs where kind = 'msg.send_scheduled'
           and key = tests.id('first')::text), true, 'the job runs at its instant');
select is(worker.scheduled_send(tests.id('first')), 'early', 'never before it');

-- ---------- At its time ----------

update msg.scheduled_messages set send_at = now() - interval '1 second' where id = tests.id('first');
select is(worker.scheduled_send(tests.id('first')), 'sent', 'at its time it goes');
select results_eq($$ select m.body, m.state, m.sent_by, c.holder, c.held_by from msg.messages m
                     join msg.conversations c on c.id = m.conversation_id where m.direction = 'out' $$,
  $$ values ('Amanhã cedo eu confirmo o horário.', 'queued', tests.id('person_a'), 'person', tests.id('person_a')) $$,
  'as a message sent by hand: to the outbox, the conversation its author''s');
select is(worker.scheduled_send(tests.id('first')), 'none', 'once');

-- ---------- What could not go out ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('second', api.message_schedule(tests.id('conv'), 'Pode me mandar o comprovante?',
  now() + interval '2 hours'));
select tests.sign_out();
update msg.scheduled_messages set send_at = now() where id = tests.id('second');
update msg.conversations set last_inbound_at = now() - interval '25 hours' where id = tests.id('conv');
select is(worker.scheduled_send(tests.id('second')), 'window_closed', 'outside the 24 hours it does not go');
select is((select for_user from ops.attention where kind = 'msg.scheduled_failed' and subject_id = tests.id('second')::text),
  tests.id('person_a'), 'and waits for its author, with why');
select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.message_schedule_end(tests.id('second')) $$, 'P0002', 'scheduled_not_found',
  'another person of the firm does not set it aside');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.message_schedule_end(tests.id('second')), 'dismissed', 'its author sets it aside');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'msg.scheduled_failed'), 0, 'and the line closes');

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.message_schedule(tests.id('conv'), 'Oi', now() + interval '1 hour') $$, 'P0002',
  'conversation_not_found', 'another firm cannot leave one in the conversation');
select tests.sign_out();

select * from finish();
