-- WhatsApp Web through the platform's OpenWA, the way of the pilot (the user, 2026-12-15), with two firms: who manages
-- the firm links its number by a QR after accepting the risk, a lawyer does not; the worker writes the QR and records
-- the phone that read it; a phone that is another firm's number is refused, and its session is ended at OpenWA by the
-- net; the QR read again for the number in use must be read by the same phone; a number that stops answering tells who
-- manages after the minutes of the setting, and one whose session is gone is disconnected; an echo of OneJur's own
-- message is OneJur's, never the phone's. OneJur's own number, linked by an operator alone, takes the urgent lines of a
-- person's bell to their WhatsApp, which they may refuse; a line read before it goes is skipped.
select plan(55);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
select tests.operator();

-- ---------- A firm links its number by the QR ----------

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.web_link_begin(true) $$, '42501', 'not_allowed',
  'a lawyer who does not manage the firm does not link it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.web_link_begin(false) $$, '22023', 'risk_not_accepted', 'the risk is accepted first');
select tests.keep('link_a', api.web_link_begin(true));
select is(api.web_link_begin(true), tests.id('link_a'), 'an open linking is the same one');
select is((api.whatsapp_view() -> 'link' ->> 'state'), 'asked', 'the firm reads its linking');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'msg.web_link' and key = tests.id('link_a')::text), 1,
  'the worker is asked to make the session');
select tests.sign_in(tests.id('person_b'));
select is(api.web_link_cancel(tests.id('link_a')), false, 'another firm never stops it');
select tests.sign_out();

select tests.as_worker();
select is((worker.web_link_target(tests.id('link_a')) ->> 'again')::boolean, false, 'a new number, not one read again');
select is(worker.web_link_progress(tests.id('link_a'), 'onejur-escritorio-aaaa', 'data:image/png;base64,AAAA'), true,
  'the worker writes the QR');
select is(worker.web_link_linked(tests.id('link_a'), '5562911110001'), 'linked', 'the phone that read it is recorded');
select tests.sign_out();
select tests.keep('number_a', (select id from msg.numbers where org_id = tests.id('firm_a') and state = 'active'));
select results_eq($$ select provider, phone_number_id, display_phone, web_state from msg.numbers
                     where id = tests.id('number_a') $$,
  $$ values ('openwa', 'onejur-escritorio-aaaa', '5562911110001', 'ready') $$, 'as the firm''s number of WhatsApp Web');
select is((select state from msg.web_links where id = tests.id('link_a')), 'linked', 'and the linking ends');
select tests.as_worker();
select is(worker.web_link_target(tests.id('link_a')), null, 'an ended linking is no target');
select tests.sign_out();

-- ---------- Another firm reads the QR with the same phone ----------

select tests.sign_in(tests.id('person_b'));
select tests.keep('link_b', api.web_link_begin(true));
select tests.sign_out();
select tests.as_worker();
select worker.web_link_progress(tests.id('link_b'), 'onejur-escritorio-bbbb', null);
select is(worker.web_link_linked(tests.id('link_b'), '5562911110001'), 'phone_elsewhere',
  'a phone that is another firm''s number is never linked twice');
select tests.sign_out();
select results_eq($$ select state, failure from msg.web_links where id = tests.id('link_b') $$,
  $$ values ('failed', 'phone_elsewhere') $$, 'the linking fails with why');
select tests.sign_in(tests.id('person_b'));
select is((api.whatsapp_view() -> 'link' ->> 'failure'), 'phone_elsewhere', 'and the firm reads why');
select is((api.whatsapp_view() -> 'number'), 'null'::jsonb, 'with no number');
select tests.sign_out();
select tests.as_worker();
select is(worker.web_unlink_due('onejur-escritorio-bbbb'), true, 'its session is ended at OpenWA');
select is(worker.web_unlink_due('onejur-escritorio-aaaa'), false, 'never the session of a number in use');
select cmp_ok(worker.reconcile_web_unlink(), '>=', 1, 'the net asks for it');
select worker.web_unlinked('onejur-escritorio-bbbb');
select tests.sign_out();
select isnt((select session_ended_at from msg.web_links where id = tests.id('link_b')), null, 'once, then never again');
select is((select count(*)::int from ops.jobs where kind = 'msg.web_unlink' and key = 'onejur-escritorio-bbbb'), 1,
  'one job for the session');

-- ---------- The QR read again for the number in use ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('link_a2', api.web_link_begin(true));
select tests.sign_out();
select tests.as_worker();
select is(worker.web_link_target(tests.id('link_a2')) ->> 'session_id', 'onejur-escritorio-aaaa',
  'read again for the same session');
select is(worker.web_link_linked(tests.id('link_a2'), '5562911110002'), 'other_phone',
  'read by another phone, it is refused');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select tests.keep('link_a3', api.web_link_begin(true));
select tests.sign_out();
select tests.as_worker();
select is(worker.web_link_linked(tests.id('link_a3'), '5562911110001'), 'linked', 'by the same phone, it goes');
select is(worker.web_unlink_due('onejur-escritorio-aaaa'), false, 'and the session stays');
select tests.sign_out();
select is((select count(*)::int from msg.numbers where org_id = tests.id('firm_a')), 1, 'with the same number');

-- ---------- A number that stops answering ----------

select tests.as_worker();
select is(worker.web_watch_saved('firm', tests.id('number_a'), 'disconnected'), 'offline', 'a number stops answering');
select tests.sign_out();
select is((select count(*)::int from msg.notifications where message_key = 'atendimento.bell_web_offline'), 0,
  'nobody is told before the minutes of the setting');
update msg.numbers set web_offline_since = now() - interval '20 minutes' where id = tests.id('number_a');
select tests.as_worker();
select worker.web_watch_saved('firm', tests.id('number_a'), 'disconnected');
select worker.web_watch_saved('firm', tests.id('number_a'), 'disconnected');
select tests.sign_out();
select results_eq($$ select user_id, org_id, link from msg.notifications
                     where message_key = 'atendimento.bell_web_offline' $$,
  $$ values (tests.id('person_a'), tests.id('firm_a'), '/settings/conexoes') $$,
  'then who manages the firm is told once, never the lawyer nor another firm');
select tests.as_worker();
select is(worker.web_watch_saved('firm', tests.id('number_a'), 'ready'), 'ready', 'answering again');
select tests.sign_out();
select results_eq($$ select web_state, web_offline_since, web_told_at from msg.numbers where id = tests.id('number_a') $$,
  $$ values ('ready', null::timestamptz, null::timestamptz) $$, 'it forgets the silence');

-- ---------- OneJur's own message comes back as an echo ----------

select tests.as_worker();
select is(worker.openwa_deliver(jsonb_build_array(jsonb_build_object(
  'type', 'message', 'phoneNumberId', 'onejur-escritorio-aaaa', 'from', '5562999990011', 'contactName', 'Cliente Teste',
  'providerMessageId', 'false_5562999990011@c.us_IN1', 'kind', 'text', 'body', 'Oi.'))), 1,
  'a client writes to the number of WhatsApp Web');
select tests.sign_out();
select tests.keep('conv', (select id from msg.conversations where wa_id = '5562999990011'));
select tests.sign_in(tests.id('person_a'));
select tests.keep('out_1', api.message_send(tests.id('conv'), 'Olá. Recebemos a sua mensagem.'));
select tests.sign_out();
select tests.as_worker();
select is(worker.openwa_deliver(jsonb_build_array(jsonb_build_object(
  'type', 'echo', 'phoneNumberId', 'onejur-escritorio-aaaa', 'to', '5562999990011',
  'providerMessageId', 'true_5562999990011@c.us_OUT1', 'kind', 'text', 'body', 'Olá. Recebemos a sua mensagem.'))), 1,
  'the echo of OneJur''s message is applied');
select worker.openwa_deliver(jsonb_build_array(jsonb_build_object(
  'type', 'echo', 'phoneNumberId', 'onejur-escritorio-aaaa', 'to', '5562999990011',
  'providerMessageId', 'true_5562999990011@c.us_PHONE1', 'kind', 'text', 'body', 'Escrito no celular.')));
select tests.sign_out();
select is((select wa_message_id from msg.messages where id = tests.id('out_1')), 'true_5562999990011@c.us_OUT1',
  'it gives OneJur''s message its id');
select is((select string_agg(body, '|' order by created_at) from msg.messages
           where conversation_id = tests.id('conv') and author = 'phone'), 'Escrito no celular.',
  'only what the phone wrote is the phone''s');

-- ---------- OneJur's own number, by an operator ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select admin.platform_link_begin() $$, '42501', null, 'a person of a firm never links it');
select tests.sign_out();
insert into core.person_settings (user_id, whatsapp) values (tests.id('person_a'), '5562988880001')
on conflict (user_id) do update set whatsapp = excluded.whatsapp;
select private.notify(tests.id('person_a'), tests.id('firm_a'), 'conversas', 'atendimento.bell_client_waits', 'tw:0');
select is((select count(*)::int from ops.outbound_notices where kind = 'msg.team_whatsapp'), 0,
  'with no number of OneJur, the line stays on the bell');
select tests.as_operator();
select tests.keep('plink', admin.platform_link_begin());
select tests.sign_out();
select tests.as_worker();
select worker.web_link_progress(tests.id('plink'), 'onejur-plataforma-pppp', 'data:image/png;base64,BBBB');
select is(worker.web_link_linked(tests.id('plink'), '5562911110001'), 'phone_elsewhere',
  'never with the phone of a firm''s number');
select tests.sign_out();
select tests.as_operator();
select tests.keep('plink2', admin.platform_link_begin());
select tests.sign_out();
select tests.as_worker();
select worker.web_link_progress(tests.id('plink2'), 'onejur-plataforma-qqqq', null);
select is(worker.web_link_linked(tests.id('plink2'), '5562933330001'), 'linked', 'OneJur''s number is linked');
select tests.sign_out();
select tests.as_operator();
select is((admin.platform_whatsapp() -> 'number' ->> 'display_phone'), '5562933330001', 'the operator reads it');
select tests.sign_out();

-- ---------- The urgent lines of the bell on the person's WhatsApp ----------

select private.notify(tests.id('person_a'), tests.id('firm_a'), 'conversas', 'atendimento.bell_client_waits', 'tw:1');
select private.notify(tests.id('person_a'), tests.id('firm_a'), 'conversas', 'atendimento.bell_passed_not_listed',
  'tw:2');
select private.notify(tests.id('person_c'), tests.id('firm_a'), 'conversas', 'atendimento.bell_client_waits', 'tw:3');
select is((select count(*)::int from ops.outbound_notices where kind = 'msg.team_whatsapp'), 1,
  'only a line of the list, only to who gave their WhatsApp');
select set_config('tests.o1', (select o.id from ops.outbound_notices o join msg.notifications nt on nt.id::text = o.subject_id where o.kind = 'msg.team_whatsapp' and nt.source_key = 'tw:1')::text, true);
select is((select count(*)::int from ops.jobs where kind = 'msg.team_whatsapp' and key = current_setting('tests.o1')), 1,
  'the worker is asked to send it');
select tests.as_worker();
select results_eq($$ select c ->> 'to', c ->> 'session_id', c ->> 'message_key'
                     from worker.team_whatsapp_claim(current_setting('tests.o1')::bigint) c $$,
  $$ values ('5562988880001', 'onejur-plataforma-qqqq', 'atendimento.bell_client_waits') $$,
  'claimed with who it goes to, from OneJur''s number');
select is(worker.team_whatsapp_claim(current_setting('tests.o1')::bigint), null, 'and never twice');
select worker.team_whatsapp_sent(current_setting('tests.o1')::bigint, 'sent', null);
select tests.sign_out();
select is((select state from ops.outbound_notices where id = current_setting('tests.o1')::bigint), 'sent', 'sent');

select private.notify(tests.id('person_a'), tests.id('firm_a'), 'conversas', 'atendimento.bell_client_waits', 'tw:4');
update msg.notifications set read_at = now() where source_key = 'tw:4';
select set_config('tests.o4', (select o.id from ops.outbound_notices o where o.kind = 'msg.team_whatsapp'
  and o.subject_id = (select id::text from msg.notifications where source_key = 'tw:4'))::text, true);
select tests.as_worker();
select is(worker.team_whatsapp_claim(current_setting('tests.o4')::bigint), null, 'a line read before it goes is not sent');
select tests.sign_out();
select is((select reason from ops.outbound_notices o where o.kind = 'msg.team_whatsapp'
           and o.subject_id = (select id::text from msg.notifications where source_key = 'tw:4')), 'read', 'with why');

select tests.sign_in(tests.id('person_a'));
select is(api.set_my_team_whatsapp(false), 'changed', 'the person refuses the lines on their WhatsApp');
select is(api.set_my_team_whatsapp(false), 'unchanged', 'once');
select tests.sign_out();
select private.notify(tests.id('person_a'), tests.id('firm_a'), 'conversas', 'atendimento.bell_client_waits', 'tw:5');
select is((select count(*)::int from ops.outbound_notices where kind = 'msg.team_whatsapp'), 2,
  'and nothing more goes to it');

select tests.as_operator();
select is(admin.platform_number_disconnect(), true, 'the operator cuts OneJur''s number');
select tests.sign_out();
select tests.as_worker();
select is(worker.web_unlink_due('onejur-plataforma-qqqq'), true, 'and its session is ended at OpenWA');
select tests.sign_out();

-- ---------- A session gone ----------

select tests.as_worker();
select is(worker.web_watch_saved('firm', tests.id('number_a'), 'missing'), 'gone', 'a session that OpenWA lost');
select tests.sign_out();
select results_eq($$ select state, disconnect_reason from msg.numbers where id = tests.id('number_a') $$,
  $$ values ('disconnected', 'session_gone') $$, 'disconnects the number, with why');
select is((select count(*)::int from msg.notifications where message_key = 'atendimento.bell_web_gone'
           and user_id = tests.id('person_a')), 1, 'and who manages the firm is told');

select * from finish();
