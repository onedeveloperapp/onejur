-- Who writes on WhatsApp about an open vacancy (docs/PLANO.md F11; parity TR-072), with two firms: the turn reads the
-- firm's open vacancies, never another firm's; a vacancy of another firm or one closed makes nobody a candidate, sends
-- nothing and calls a person; the vacancy the turn named makes the person its candidate with the conversation's number,
-- the answer goes out, and the funnel of clients never hears of them; the next turn knows the candidacy; and a PDF the
-- same conversation sends after is copied to the card, as their résumé.
select plan(10);

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));
select tests.keep('vacancy', api.vacancy_save(null, jsonb_build_object('title', 'Advogada júnior', 'bond', 'associado',
  'rule', 'vaga-v1', 'criteria', jsonb_build_array(jsonb_build_object('text', 'OAB ativa', 'factor', null)))));
select api.vacancy_publish(tests.id('vacancy'), 'vaga-v1', (select jsonb_agg(jsonb_build_object('id', id, 'factor', null))
  from work.vacancy_criteria where vacancy_id = tests.id('vacancy')));
select api.whatsapp_connect(null, 'simulator', 'sim-vaga-zap', null, '5562900000301', 'Simulador');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('vacancy_b', api.vacancy_save(null, jsonb_build_object('title', 'Estagiário de direito',
  'rule', 'vaga-v1', 'criteria', jsonb_build_array(jsonb_build_object('text', 'Cursando direito', 'factor', null)))));
select api.vacancy_publish(tests.id('vacancy_b'), 'vaga-v1', (select jsonb_agg(jsonb_build_object('id', id, 'factor', null))
  from work.vacancy_criteria where vacancy_id = tests.id('vacancy_b')));
select tests.sign_out();

select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'sim-vaga-zap', 'from', '5562999990301', 'contactName', 'Lia Candidata Teste',
  'providerMessageId', 'wamid.vaga1', 'kind', 'text', 'body', 'Vi a vaga de advogada júnior, ainda está aberta?',
  'timestamp', now() - interval '1 minute')));
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990301'));

-- ---------- What the turn reads ----------

select is((select jsonb_agg(v ->> 'titulo') from jsonb_array_elements(worker.turn_target(tests.id('conv')) -> 'vacancies') v),
  '["Advogada júnior"]'::jsonb, 'the turn reads the firm''s open vacancies, never another firm''s');
select is(jsonb_typeof(worker.turn_target(tests.id('conv')) -> 'candidate'), 'null', 'and no candidacy yet');

-- ---------- A vacancy that is not the firm's, or closed ----------

select is(worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'vacancy', 'reply', 'Obrigado pelo interesse.',
  'reply_mode', 'send', 'candidate', jsonb_build_object('vacancy_id', tests.id('vacancy_b'), 'fallback', 'A vaga fechou.')),
  null) ->> 'done', 'applied', 'a turn naming another firm''s vacancy is applied');
select results_eq($$ select (select count(*)::int from work.candidates),
                            (select count(*)::int from msg.messages where conversation_id = tests.id('conv') and direction = 'out'),
                            (select waits_reason from msg.conversation_flow where conversation_id = tests.id('conv')) $$,
  $$ values (0, 0, 'A vaga fechou.') $$, 'with nobody made a candidate, nothing sent and a person called');

-- ---------- The vacancy the turn named ----------

select worker.turn_apply(tests.id('conv'), jsonb_build_object('path', 'vacancy', 'reply', 'Obrigado pelo interesse.',
  'reply_mode', 'send', 'candidate', jsonb_build_object('vacancy_id', tests.id('vacancy'), 'fallback', 'A vaga fechou.')),
  null);
select results_eq($$ select name, phone, source, conversation_id from work.candidates $$,
  $$ values ('Lia Candidata Teste'::text, '5562999990301'::text, 'whatsapp'::text, tests.id('conv')) $$,
  'the person is the vacancy''s candidate, with the conversation''s name and number');
select is((select path from msg.conversation_flow where conversation_id = tests.id('conv')), 'vacancy',
  'the conversation''s path says the selection');
select is((select body from msg.messages where conversation_id = tests.id('conv') and direction = 'out'),
  'Obrigado pelo interesse.', 'and the answer goes out');
select results_eq($$ select (select count(*)::int from core.people where phone like '%999990301'),
                            (select person_id from msg.conversations where id = tests.id('conv')) $$,
  $$ values (0, null::uuid) $$, 'never a person of the funnel of clients');
select is(worker.turn_target(tests.id('conv')) #>> '{candidate,vaga}', 'Advogada júnior',
  'the next turn knows the candidacy');

-- ---------- The résumé sent after ----------

insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
values (tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/whatsapp_media/' || gen_random_uuid(),
  'upload', 'cv.pdf', 'application/pdf', 500, repeat('d', 64), 'stored', now(), now())
returning tests.keep('media', id);
insert into msg.messages (org_id, conversation_id, number_id, direction, kind, state, author, wa_at)
select tests.id('firm_a'), tests.id('conv'), c.number_id, 'in', 'document', 'received', 'client', now()
from msg.conversations c where c.id = tests.id('conv')
returning tests.keep('message', id);
select worker.media_stored(tests.id('message'), tests.id('media'));
select is((select payload ->> 'file' from ops.jobs where kind = 'work.resume_from_conversation'
           and key = (select id from work.candidates where conversation_id = tests.id('conv'))::text),
  tests.id('media')::text, 'a PDF the conversation sends after is copied to the card as the résumé');

select * from finish();
