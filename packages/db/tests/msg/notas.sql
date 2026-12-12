-- The team's notes and the firm's ready answers (docs/PLANO.md F4; parity AT-050, AT-056), with two firms: a note stays
-- in the conversation, never sent, and tells only the people of the firm it cites; a ready answer's shortcut is the
-- firm's, once; nothing crosses firms.
select plan(13);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1',
  'kind', 'text', 'body', 'Oi', 'timestamp', now())));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990001'));

-- ---------- Notes ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.note_add(%L, %L, null)', tests.id('conv'), ' '), '22023', 'note_invalid',
  'a note says something');
select tests.keep('note', api.note_add(tests.id('conv'), 'Cliente ligou, quer falar com o Dr. Teste.',
  array[tests.id('person_c'), tests.id('person_b'), tests.id('person_a')]));
select is((select mentions from msg.notes where id = tests.id('note')), array[tests.id('person_c')],
  'only people of the firm are cited, never the writer');
select tests.sign_out();
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_c')
           and message_key = 'atendimento.bell_mention'), 1, 'and the person cited is told');
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_b')), 0,
  'never a person of another firm');
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from msg.messages where body like 'Cliente ligou%'), 0, 'a note is never sent');
select is(jsonb_array_length(api.conversation_thread(tests.id('conv')) -> 'notes'), 1, 'the conversation shows it');

-- ---------- Ready answers ----------

select throws_ok($$ select api.quick_reply_save(null, 'Horário!', 'x') $$, '22023', 'shortcut_invalid',
  'a shortcut is a short word');
select tests.keep('reply', api.quick_reply_save(null, 'horario', 'O escritório atende de segunda a sexta, das 9h às 18h.'));
select throws_ok($$ select api.quick_reply_save(null, 'horario', 'Outro texto.') $$, '23505', 'shortcut_taken',
  'a shortcut is the firm''s once');
select is(api.quick_reply_save(tests.id('reply'), 'HORARIO', 'Atendemos das 9h às 18h.'), tests.id('reply'),
  'an answer is changed by its id, its shortcut in small letters');
select is((api.quick_replies() #>> '{replies,0,body}'), 'Atendemos das 9h às 18h.', 'the firm reads its answers');
select is(jsonb_array_length(api.quick_replies() -> 'people'), 1, 'and the people a note may cite');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.quick_replies() -> 'replies'), 0, 'another firm reads none of them');
select is(api.quick_reply_remove(tests.id('reply')), false, 'nor removes one');
select tests.sign_out();
