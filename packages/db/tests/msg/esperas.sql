-- The client's waits (docs/PLANO.md F4; parity AT-052), with two firms: the client's message opens one, the messages
-- after it open no second; a notice answers nobody; OneJur's answer ends OneJur's wait; OneJur calling a person makes
-- it the team's, which only a person's answer ends; a call given back before anybody answered is dropped; OneJur
-- reading and not answering drops it; SAIR drops it; OneJur holding it past 24 hours drops it; the simulator's numbers
-- and the firm's own people are not counted; nothing crosses firms.
select plan(23);

select tests.two_firms();
select tests.sign_in(tests.id('person_a'));
select api.whatsapp_connect(null, 'simulator', 'sim-aaaaaaaa', null, '5562900000001', 'Simulador');
select tests.sign_out();
select set_config('app.actor', '', true);

create function pg_temp.say(p_id text, p_body text) returns void language sql as $$
  select api.whatsapp_deliver('simulator', jsonb_build_array(jsonb_build_object('type', 'message', 'phoneNumberId',
    'sim-aaaaaaaa', 'from', '5562999990001', 'providerMessageId', p_id, 'kind', 'text', 'body', p_body)))
$$;
create function pg_temp.out(p_author text, p_reply boolean default null) returns void language sql as $$
  insert into msg.messages (org_id, conversation_id, number_id, direction, kind, body, state, author, sent_by, reply,
                            created_at)
  select c.org_id, c.id, c.number_id, 'out', 'text', 'Mensagem do escritório.', 'queued', p_author,
         case when p_author = 'person' then tests.id('person_a') end, p_reply, clock_timestamp()
  from msg.conversations c
$$;
create function pg_temp.open_wait() returns msg.waits language sql as $$
  select * from msg.waits where ended_at is null and dropped_at is null
$$;

select pg_temp.say('wamid.1', 'Oi, tudo bem?');
select tests.keep('conv', (select id from msg.conversations));
select results_eq($$ select cause, owner, counted, start_message_id from pg_temp.open_wait() $$,
  $$ values ('message', 'onejur', false, (select id from msg.messages where wa_message_id = 'wamid.1')) $$,
  'the client''s message opens a wait, OneJur''s, not counted on the simulator''s number');
select is((select count(*)::int from ops.jobs where kind = 'msg.wait_window'
           and run_at = (select started_at from pg_temp.open_wait()) + interval '24 hours'), 1,
  'due to be dropped 24 hours after it began');
select pg_temp.say('wamid.2', 'Alguém aí?');
select is((select count(*)::int from msg.waits), 1, 'what the client writes meanwhile opens no second');

select pg_temp.out('onejur', false);
select is((select count(*)::int from pg_temp.open_wait()), 1, 'a notice answers nobody');
select pg_temp.out('onejur');
select results_eq($$ select ended_by, end_message_id is not null from msg.waits $$, $$ values ('onejur', true) $$,
  'OneJur''s answer ends OneJur''s wait');
select tests.sign_in(tests.id('person_a'));
select is((select m -> 'answered' ->> 'by' from jsonb_array_elements(api.conversation_thread(tests.id('conv')) -> 'messages') m
           where m -> 'answered' is not null and m -> 'answered' <> 'null'::jsonb), 'onejur',
  'the thread says which answer ended the wait, and whose');
select tests.sign_out();

-- ---------- The team ----------

-- Each step reads only its own wait: the closed ones are history.
create function pg_temp.forget() returns void language sql as $$
  delete from msg.waits where ended_at is not null or dropped_at is not null
$$;
select pg_temp.forget();

select pg_temp.say('wamid.3', 'Quero falar com o advogado.');
update msg.conversation_flow set waits_team_since = now(), waits_reason = 'Quer falar com o advogado.'
where conversation_id = tests.id('conv');
insert into msg.conversation_flow (conversation_id, org_id, waits_team_since, waits_reason)
select tests.id('conv'), tests.id('firm_a'), now(), 'Quer falar com o advogado.'
where not exists (select 1 from msg.conversation_flow where conversation_id = tests.id('conv'));
select is((select owner from pg_temp.open_wait()), 'team', 'OneJur calling a person makes the wait the team''s');
select results_eq($$ select kind, for_user from ops.attention where subject_id = tests.id('conv')::text $$,
  $$ values ('msg.waits_team', null::uuid) $$, 'a line of attention for whoever answers clients, while nobody holds it');
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select (api.conversations_counts() ->> 'equipe')::int,
                            (select count(*)::int from api.conversations_list('equipe', 1)) $$,
  $$ values (1, 1) $$, '"Esperando você" counts and lists it, as the line says');
select tests.sign_out();
select pg_temp.out('onejur');
select is((select count(*)::int from pg_temp.open_wait()), 1, 'which OneJur''s answer never ends');
select pg_temp.out('person');
select is((select ended_by from msg.waits), 'person', 'a person''s answer ends it');
select is((select count(*)::int from ops.attention where kind = 'msg.waits_team'), 0, 'and its line closes');
select pg_temp.forget();

update msg.conversation_flow set waits_team_since = null, waits_reason = null where conversation_id = tests.id('conv');
update msg.conversation_flow set waits_team_since = now(), waits_reason = 'Uma pessoa precisa ver.'
where conversation_id = tests.id('conv');
select results_eq($$ select cause, owner from pg_temp.open_wait() $$, $$ values ('called', 'team') $$,
  'called with nothing unanswered, a wait opens, the team''s');
update msg.conversations set holder = 'person', held_by = tests.id('person_a') where id = tests.id('conv');
select is((select for_user from ops.attention where kind = 'msg.waits_team'), tests.id('person_a'),
  'taken by a person, the line is theirs');
update msg.conversations set holder = 'onejur', held_by = null where id = tests.id('conv');
select is((select dropped_why from msg.waits), 'given_back',
  'given back to OneJur before anybody answered, it is dropped');
select pg_temp.forget();

-- ---------- Dropped ----------

update msg.conversation_flow set waits_team_since = null, waits_reason = null where conversation_id = tests.id('conv');
select pg_temp.say('wamid.4', 'Ok.');
select worker.turn_apply(tests.id('conv'), '{"seen_until": null}'::jsonb, 'test');
select is((select dropped_why from msg.waits), 'not_answered',
  'OneJur read it and chose not to answer: dropped');
select pg_temp.forget();

select pg_temp.say('wamid.5', 'Mais uma coisa.');
update msg.waits set started_at = now() - interval '25 hours' where ended_at is null and dropped_at is null;
select is(worker.reconcile_wait_window(), 1, 'the net wakes OneJur''s wait past the 24 hours');
select is(worker.wait_window((select id from pg_temp.open_wait())), true, 'held past the 24 hours, it is dropped');
select pg_temp.forget();

select pg_temp.say('wamid.6', 'Mais outra.');
select pg_temp.say('wamid.7', 'SAIR');
select is((select dropped_why from msg.waits), 'stopped', 'SAIR drops it');

-- ---------- What counts ----------

update msg.numbers set provider = 'meta' where org_id = tests.id('firm_a');
select is(private.wait_counted(tests.id('conv')), true, 'a client on a real number counts');
insert into core.person_settings (user_id, whatsapp) values (tests.id('person_a'), '5562999990001')
on conflict (user_id) do update set whatsapp = excluded.whatsapp;
select is(private.wait_counted(tests.id('conv')), false, 'a person of the firm does not');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from msg.waits), 0, 'a person of another firm sees no wait of this one');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select ok((select count(*)::int from msg.waits) > 0, 'the firm''s people read its waits');
select tests.sign_out();

select * from finish();
