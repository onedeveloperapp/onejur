-- An audio a client sends in a conversation, heard (parity AT-012, AT-019, AT-043; D26; the user, 2026-12-16), with two
-- firms: kept among the audios OneJur hears and heard; OneJur's turn waits for it and reads what was said; one not heard
-- is said so; an audio that answers the question OneJur asked about the account is the answer; the hourly net finds an
-- audio with no hearing; nothing crosses firms.
select plan(16);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source) values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);

create function pg_temp.audio(p_from text, p_id text) returns uuid language sql as $$
  select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
    'sim-aaaaaaaa', 'from', p_from, 'providerMessageId', p_id, 'kind', 'audio', 'body', null,
    'media', jsonb_build_object('id', 'sim:sim/x/' || p_id, 'mimeType', 'audio/ogg; codecs=opus', 'filename', null))));
  select id from msg.messages where wa_message_id = p_id;
$$;
create function pg_temp.kept(p_message uuid) returns uuid language sql as $$
  select worker.media_stored(p_message, (select r.file_id from worker.media_reserve(p_message, 48000, 'audio/ogg', null) r));
  select media_file_id from msg.messages where id = p_message;
$$;

-- ---------- A new person sends an audio ----------

select tests.keep('audio', pg_temp.audio('5562999990009', 'wamid.1'));
select tests.keep('conv', (select conversation_id from msg.messages where id = tests.id('audio')));
select results_eq($$ select (select media_state from msg.messages where id = tests.id('audio')),
                            (select count(*)::int from ops.jobs where kind = 'msg.fetch_media' and key = tests.id('audio')::text),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn' and key = tests.id('conv')::text) $$,
  $$ values ('fetching', 1, 1) $$, 'the audio is fetched, and OneJur''s turn is due');
select is((worker.turn_target(tests.id('conv')) ->> 'waiting_audio')::boolean, true, 'the turn waits while it is fetched');
select tests.keep('file', pg_temp.kept(tests.id('audio')));
select is((select purpose || ':' || mime from docs.files where id = tests.id('file')), 'account_audio:audio/ogg',
  'kept among the audios OneJur hears, never refused as an upload');
select results_eq($$ select (select transcript_state from msg.messages where id = tests.id('audio')),
                            (select count(*)::int from ops.jobs where kind = 'msg.transcribe_audio'
                               and key = tests.id('audio')::text) $$,
  $$ values ('waiting', 1) $$, 'and it is heard');
select is(worker.audio_transcribe_target(tests.id('audio')) ->> 'file_state', 'reserved',
  'the hearing reads the audio, and waits for its measure');
select is((worker.turn_target(tests.id('conv')) ->> 'waiting_audio')::boolean, true, 'the turn waits while it is heard');

delete from ops.jobs where kind = 'msg.turn';
select worker.audio_transcribed(tests.id('audio'), 'ready', ' Meu voo para Lisboa atrasou seis horas. ');
select results_eq($$ select transcript, transcript_state from msg.messages where id = tests.id('audio') $$,
  $$ values ('Meu voo para Lisboa atrasou seis horas.', 'ready') $$, 'what was said is kept on the message');
select is((select count(*)::int from ops.jobs where kind = 'msg.turn' and key = tests.id('conv')::text), 1,
  'and OneJur''s turn comes');
select is(worker.turn_target(tests.id('conv')) -> 'messages' -> 0 ->> 'texto',
  '(áudio) Meu voo para Lisboa atrasou seis horas.', 'the turn reads what was said');
select is((worker.turn_target(tests.id('conv')) ->> 'waiting_audio')::boolean, false, 'and waits no more');
select worker.audio_transcribed(tests.id('audio'), 'failed', null);
select is((select transcript_state from msg.messages where id = tests.id('audio')), 'ready', 'an audio is heard once');

-- ---------- One not heard ----------

select tests.keep('unheard', pg_temp.audio('5562999990009', 'wamid.2'));
select pg_temp.kept(tests.id('unheard'));
select worker.audio_transcribed(tests.id('unheard'), 'failed', null);
select is((select m ->> 'texto' from jsonb_array_elements(worker.turn_target(tests.id('conv')) -> 'messages') m
           where m ->> 'texto' like '[%'),
  '[áudio que não foi possível ouvir]', 'one not heard is said so to the turn, never as words of the person');

-- ---------- The audio that answers a question ----------

select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
update core.people set phone = '62999990001' where id = tests.id('maria');
update cases.cases set stage = 'documents' where id = tests.id('case_a');
update cases.needs set state = 'accepted' where case_id = tests.id('case_a');
insert into cases.answers (org_id, case_id, round, code, question)
values (tests.id('firm_a'), tests.id('case_a'), 1, 'aviso', 'Quando você soube do problema?')
returning tests.keep('question', id);
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.3', 'kind', 'text', 'body', 'Oi')));
select tests.keep('maria_conv', (select conversation_id from msg.messages where wa_message_id = 'wamid.3'));
update msg.conversations set person_id = tests.id('maria') where id = tests.id('maria_conv');
select worker.question_write(tests.id('maria_conv'), 'Quando você soube do problema?', tests.id('question'));
delete from ops.jobs where kind in ('msg.turn', 'msg.question', 'msg.client_link');
select tests.keep('answer', pg_temp.audio('5562999990001', 'wamid.4'));
select results_eq($$ select (select count(*)::int from ops.jobs where kind = 'msg.question'),
                            (select count(*)::int from ops.jobs where kind = 'msg.turn') $$,
  $$ values (0, 0) $$, 'an audio while a question waits is heard first, never asked again in words');
select pg_temp.kept(tests.id('answer'));
select worker.audio_transcribed(tests.id('answer'), 'ready', 'Soube no aeroporto, no dia do voo.');
select results_eq($$ select answer, channel, message_id from cases.answers where id = tests.id('question') $$,
  $$ values ('Soube no aeroporto, no dia do voo.', 'whatsapp', tests.id('answer')) $$,
  'what was said is the answer, kept with the WhatsApp and the audio');

-- ---------- The hourly net ----------

select tests.keep('lost', pg_temp.audio('5562999990009', 'wamid.5'));
select pg_temp.kept(tests.id('lost'));
delete from ops.jobs where kind = 'msg.transcribe_audio';
select is(worker.reconcile_transcribe_audio(), 1, 'an audio still waiting with no hearing is found by the net');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select worker.audio_transcribe_target(tests.id('lost')) $$, '42501', null,
  'a person of a firm never reaches it');
select tests.sign_out();

select * from finish();
