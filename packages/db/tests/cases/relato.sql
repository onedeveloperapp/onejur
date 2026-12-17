-- The client's account of what happened (docs/PLANO.md F3; parity CA-030, CA-031, CA-032, CA-073), with two firms: an
-- account written by the firm is ready at once and the order of the facts is written from it; an audio waits for its
-- bytes, then for its transcription; the order written by OneJur, with what the account lacks and its questions; one
-- held for a person is decided on the case (approved, returned with what to change, rejected); the client writes on
-- the link, sees the order once it is the case's and confirms it or says what is wrong, which writes it again within
-- the rounds and past them waits for the firm; the case's facts carry it; nothing crosses firms.
select plan(40);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'), (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'), '{"full_name": "Maria da Silva Teste"}'::jsonb, null,
  null) ->> 'case')::uuid);
select set_config('tests.link', api.client_link_make(tests.id('case_a'))::text, false);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'), '{"full_name": "João Teste"}'::jsonb, null, null)
  ->> 'case')::uuid);
select tests.sign_out();
select set_config('app.actor', '', true);
delete from ops.jobs where kind in ('cases.account_order', 'cases.account_transcribe', 'cases.state');

-- ---------- The firm writes, and sends an audio ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.account_write(%L, %L)', tests.id('case_a'), 'curto'), '22023',
  'account_text_invalid', 'an account says something');
select tests.keep('written', api.account_write(tests.id('case_a'),
  'No dia 20 o banco cobrou uma tarifa que eu não contratei e não devolveu.'));
select is((select state from cases.accounts where id = tests.id('written')), 'ready', 'a written account is ready at once');
select is((select state from cases.account_order where case_id = tests.id('case_a')), 'ordering',
  'and the order of the facts is written from it');
select tests.keep('audio', (select r.file_id from api.account_audio_reserve(tests.id('case_a'), 'relato.ogg',
  'audio/ogg', 120000) r));
select is((select state from cases.accounts where file_id = tests.id('audio')), 'sending', 'an audio waits for its bytes');
select throws_ok(format('select * from api.account_audio_reserve(%L, %L, %L, 100)', tests.id('case_a'), 'relato.pdf',
  'application/pdf'), '22023', 'type_not_allowed', 'only what a phone records');
select is(api.account_audio_finish(tests.id('audio')), 'transcribing', 'its bytes came: OneJur transcribes it');
select is(api.account_audio_finish(tests.id('audio')), 'transcribing', 'a second call answers its state');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'cases.account_transcribe'), 1, 'the transcription is due');
select is((select count(*)::int from ops.jobs where kind = 'cases.account_order' and key = tests.id('case_a')::text), 1,
  'and the order once');
select is((select count(*)::int from ops.audit_events where action = 'cases.account_sent'), 2,
  'each account on the record');

-- ---------- The worker transcribes and writes the order ----------

select tests.keep('audio_account', (select id from cases.accounts where file_id = tests.id('audio')));
select is((worker.account_transcribe_target(tests.id('audio_account')) ->> 'mime'), 'audio/ogg',
  'the transcription reads the audio');
select is(worker.account_transcribed(tests.id('audio_account'), 'ready', null, null,
  'Depois liguei no banco e disseram que não iam devolver.'), 'ready', 'transcribed, its text is kept');
select is(jsonb_array_length(worker.account_order_target(tests.id('case_a')) -> 'accounts'), 2,
  'the order reads every account ready, in the order they came');
select is(worker.account_ordered(tests.id('case_a'), 'ready', null, null, null,
  '{"cronologia": "20/09: cobrança da tarifa.\nDepois: o banco recusou devolver.", "faltam": ["pedido", "outro"],
    "perguntas": ["O que você espera do processo?"], "parte_contraria": {"nome": "Banco Exemplo", "tipo": "empresa"}}'::jsonb),
  'ready', 'OneJur writes the order');
select results_eq($$ select state, missing, opponent ->> 'nome', rounds::int, decided_how
                     from cases.account_order where case_id = tests.id('case_a') $$,
  $$ values ('ready', array['pedido']::text[], 'Banco Exemplo', 1, 'onejur') $$,
  'with what is missing (only the known points), the other party and its round');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,account,order}', 'ready', 'the case''s facts carry it');
select is(worker.account_ordered(tests.id('case_a'), 'ready', null, null, null, '{"cronologia": "x"}'::jsonb), 'nothing',
  'an order not being written is not written over');

-- ---------- The client on the link ----------

select is(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) #>> '{account,order,chronology}',
  '20/09: cobrança da tarifa.' || chr(10) || 'Depois: o banco recusou devolver.', 'the client reads the order once it is the case''s');
select is(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) #>> '{account,sent}', '2',
  'and how many accounts came');
select throws_ok(format('select api.link_order_answer(%L, %L, null)', current_setting('tests.link')::jsonb ->> 'token',
  'contested'), '22023', 'note_required', 'saying it is wrong says what');
select is(api.link_order_answer(current_setting('tests.link')::jsonb ->> 'token', 'contested',
  'A cobrança foi no dia 21.'), 'contested', 'the client says what is wrong');
select is((select state from cases.account_order where case_id = tests.id('case_a')), 'ordering',
  'and OneJur writes it again');
select is(worker.account_order_target(tests.id('case_a')) ->> 'client_note', 'A cobrança foi no dia 21.',
  'with what the client said');
select is(worker.account_ordered(tests.id('case_a'), 'ready', null, null, null,
  '{"cronologia": "21/09: cobrança da tarifa.", "faltam": [], "perguntas": []}'::jsonb), 'ready', 'written again');
select results_eq($$ select rounds::int, client_answer, client_note from cases.account_order where case_id = tests.id('case_a') $$,
  $$ values (2, null::text, null::text) $$, 'in its next round, for the client to confirm again');
select tests.keep('written_link', api.link_account_write(current_setting('tests.link')::jsonb ->> 'token',
  'Esqueci de dizer que a tarifa voltou a ser cobrada em outubro.'));
select is((select source from cases.accounts where id = tests.id('written_link')), 'link', 'the client writes on the link');
select is(worker.account_ordered(tests.id('case_a'), 'ready', null, null, null,
  '{"cronologia": "21/09 e outubro: cobranças da tarifa.", "faltam": [], "perguntas": []}'::jsonb), 'ready',
  'and the order is written with it');
update cases.account_order set rounds = 3 where case_id = tests.id('case_a');
select is(api.link_order_answer(current_setting('tests.link')::jsonb ->> 'token', 'contested', 'Ainda está errado.'),
  'contested', 'past the rounds, the client still says it');
select is((select state from cases.account_order where case_id = tests.id('case_a')), 'ready',
  'and it waits for the firm, never written again alone');
select is(api.link_order_answer(current_setting('tests.link')::jsonb ->> 'token', 'confirmed', null), 'contested',
  'an answer given stays');

-- ---------- Held for a person of the firm ----------

update cases.account_order set state = 'ordering', client_answer = null, client_note = null, client_at = null
where case_id = tests.id('case_a');
select worker.account_ordered(tests.id('case_a'), 'to_approve', null, null, null,
  '{"cronologia": "Uma proposta.", "faltam": [], "perguntas": []}'::jsonb);
select is(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) #>> '{account,order,chronology}', null,
  'an order that waits for the firm is not the client''s to read');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.order_decide(%L, %L, null)', tests.id('case_a'), 'returned'), '22023',
  'note_required', 'returning it says what to change');
select is(api.order_decide(tests.id('case_a'), 'returned', 'Ponha a data da reclamação.'), 'returned',
  'returned with what to change');
select is((select firm_note from cases.account_order where case_id = tests.id('case_a')), 'Ponha a data da reclamação.',
  'OneJur writes it again with the note');
select tests.sign_out();
select worker.account_ordered(tests.id('case_a'), 'to_approve', null, null, null,
  '{"cronologia": "Outra proposta.", "faltam": [], "perguntas": []}'::jsonb);
select tests.sign_in(tests.id('person_a'));
select is(api.order_decide(tests.id('case_a'), 'approved', null), 'approved', 'approved');
select results_eq($$ select state, decided_how from cases.account_order where case_id = tests.id('case_a') $$,
  $$ values ('ready', 'person') $$, 'it is the case''s order, decided by a person');
select is((api.case_accounts(tests.id('case_a')) ->> 'can_go_on')::boolean, true,
  'a partner is offered to go on without the answers');
select tests.sign_out();

-- ---------- Nothing across firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.case_accounts(tests.id('case_a')), null, 'another firm reads none of its account');
select throws_ok(format('select api.account_write(%L, %L)', tests.id('case_a'),
  'Um relato qualquer escrito por outra firma.'), 'P0002', 'case_not_found', 'nor writes in it');
select is((select count(*)::int from cases.accounts), 0, 'nor reads its rows');
select tests.sign_out();
