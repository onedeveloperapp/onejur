-- The common families (docs/PLANO.md F0), with two firms: notices reserved once and never sent twice, timelines, links
-- by token, the bell, the app's failures and the firm's files.
select plan(23);

select tests.two_firms();
select tests.keep('colleague_a', tests.person('colega.a'));
select tests.member(tests.id('firm_a'), tests.id('colleague_a'));

-- Notices: once per occurrence; sending, then sent; a forgotten send is unconfirmed, never sent again.
select tests.sign_in(tests.id('person_a'));
select ok(private.notice_reserve('client.lembrete', tests.id('firm_a'), 'whatsapp', 'caso', '1', 'pessoa:9', '7d') > 0, 'a notice is reserved');
select is(private.notice_reserve('client.lembrete', tests.id('firm_a'), 'whatsapp', 'caso', '1', 'pessoa:9', '7d'), null, 'the same occurrence is not reserved twice');
select throws_ok($$ select private.notice_reserve('client.lembrete', tests.id('firm_b'), 'whatsapp', 'caso', '1', 'pessoa:9', '7d') $$, '42501', 'notice_other_firm', 'not for another firm');
select tests.sign_out();
select set_config('tests.notice', (select id::text from ops.outbound_notices where occurrence = '7d'), true);
select isnt_empty($$ select * from worker.notice_sending(current_setting('tests.notice')::bigint) $$, 'the send begins');
select is_empty($$ select * from worker.notice_sending(current_setting('tests.notice')::bigint) $$, 'and cannot begin twice');
select isnt_empty(
  $$ select * from worker.notice_sending(current_setting('tests.notice')::bigint, true) $$,
  'a retry of its own job takes it again, to send under the same key'
);
update ops.outbound_notices set sending_at = now() - interval '1 hour' where id = current_setting('tests.notice')::bigint;
select is(worker.notices_unconfirm(), 1, 'a send forgotten for an hour is unconfirmed');
select is_empty(
  $$ select * from worker.notice_sending(current_setting('tests.notice')::bigint, true) $$,
  'and no retry takes it again'
);
select is(worker.notice_done(current_setting('tests.notice')::bigint, 'sent'), false, 'an unconfirmed notice is never marked sent afterwards');

-- Timelines: the actor derived, the firm's own.
select tests.sign_in(tests.id('person_a'));
select ok(private.record_event('caso', '1', tests.id('firm_a'), 'caso.aberto', '{"n": 1}') > 0, 'a timeline line is recorded');
select is((select actor_type from ops.entity_events where entity_id = '1'), 'person', 'by a person');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from ops.entity_events), 0, 'B reads nothing of A''s timelines');
select tests.sign_out();

-- Links by token: shown once, kept as a hash, resolved while valid, ended at once.
select set_config('tests.token', private.access_link_create('cliente', tests.id('firm_a'), 'caso', '1', now() + interval '1 day'), true);
select is(length(current_setting('tests.token')), 32, 'a token of 24 bytes, URL-safe');
select is((select count(*)::int from core.access_links where token_hash = sha256(convert_to(current_setting('tests.token'), 'UTF8'))), 1, 'only its hash is kept');
set local role anon;
select results_eq($$ select purpose, subject_id from private.access_link_resolve(current_setting('tests.token')) $$, $$ values ('cliente', '1') $$, 'a visitor with the token opens it');
select is_empty($$ select * from private.access_link_resolve('nao-existe') $$, 'a wrong token opens nothing');
reset role;
select ok(private.access_link_revoke((select id from core.access_links where subject_id = '1')), 'the link is revoked');
select is_empty($$ select * from private.access_link_resolve(current_setting('tests.token')) $$, 'a revoked link opens nothing');

-- The bell: once per source, each person's own.
select private.notify(tests.id('colleague_a'), tests.id('firm_a'), 'tests.sino', 'teste.sino', 'fonte:1');
select is(private.notify(tests.id('colleague_a'), tests.id('firm_a'), 'tests.sino', 'teste.sino', 'fonte:1'), null, 'the same source rings once');
select tests.sign_in(tests.id('person_a'));
select is((select count(*)::int from api.my_bell()), 0, 'the owner does not read a colleague''s bell');
select tests.sign_out();
select tests.sign_in(tests.id('colleague_a'));
select results_eq($$ select message_key, is_new from api.my_bell() $$, $$ values ('teste.sino', true) $$, 'the colleague reads it as new');
select api.bell_seen();
select is((select is_new from api.my_bell() limit 1), false, 'after looking, it is no longer new');
select tests.sign_out();

-- The app's failures, counted per window.
select private.alert_count('app_failure', 'action:casos.abrir', 'sql_23505');
select is(private.alert_count('app_failure', 'action:casos.abrir', 'sql_23505'), 2, 'failures add up in their window of 15 minutes');

select * from finish();
