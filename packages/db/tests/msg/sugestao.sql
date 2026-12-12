-- The suggested answer (docs/PLANO.md F4; parity AT-037), with two firms: a person of the firm asks for one in a
-- conversation; it is asked of the worker, which reads the conversation and the team's notes and writes only the
-- suggestion's row; a new ask replaces the person's earlier one; it is read by its own person alone; at most
-- suggestions_per_hour an hour; nothing is sent; nothing crosses firms.
select plan(11);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'atendimento');
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select set_config('app.actor', '', true);
select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
  'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', 'wamid.1', 'kind', 'text',
  'body', 'Quando sai o meu dinheiro?', 'contactName', 'Maria Teste')));
select tests.keep('conv', (select id from msg.conversations));
insert into msg.notes (org_id, conversation_id, author, body)
values (tests.id('firm_a'), tests.id('conv'), tests.id('person_a'), 'Pedir o comprovante do Pix.');
delete from ops.jobs;

select tests.sign_in(tests.id('person_c'));
select tests.keep('first', api.conversation_suggest(tests.id('conv')));
select tests.keep('second', api.conversation_suggest(tests.id('conv')));
select results_eq($$ select id, status from msg.suggestions $$, $$ values (tests.id('second'), 'waiting') $$,
  'a new ask replaces the person''s earlier one, and waits');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'msg.suggest' and key = tests.id('second')::text), 1,
  'asked of the worker');
select is(worker.suggest_target(tests.id('second')) #>> '{mensagens,0,texto}', 'Quando sai o meu dinheiro?',
  'the worker reads the conversation');
select is(worker.suggest_target(tests.id('second')) #>> '{notas,0}', 'Pedir o comprovante do Pix.',
  'and the team''s notes');
select is(worker.suggest_target(tests.id('second')) ->> 'primeiro_nome', 'Maria', 'and who writes, by their first name');
select is(worker.suggest_done(tests.id('second'), 'Oi, Maria. Pode me mandar o comprovante do Pix?', false, null), true,
  'the suggestion is written');
select results_eq($$ select status, body, (select count(*)::int from msg.messages where direction = 'out') from msg.suggestions $$,
  $$ values ('done', 'Oi, Maria. Pode me mandar o comprovante do Pix?', 0) $$, 'and nothing is sent');

update ref.settings set value = '1'::jsonb where key = 'suggestions_per_hour';
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from msg.suggestions), 0, 'another person of the firm does not read it');
select throws_ok($$ select api.conversation_suggest(tests.id('conv')) $$, '54000', 'suggest_limit',
  'at most suggestions_per_hour an hour');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.conversation_suggest(tests.id('conv')) $$, 'P0002', 'conversation_not_found',
  'another firm cannot ask about the conversation');
select is((select count(*)::int from msg.suggestions), 0, 'nor reads the suggestion');
select tests.sign_out();

select * from finish();
