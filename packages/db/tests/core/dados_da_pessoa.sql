-- The person's own data (parity ID-A13, OP-A18; D10), with two firms: what a person takes away is theirs alone; the
-- request to delete the account, once, withdrawn, declined or carried out, with the operators told; and who may.
select plan(46);

select tests.two_firms();
select tests.operator();
select tests.keep('colleague', tests.person('colega.b'));
select tests.member(tests.id('firm_b'), tests.id('colleague'));
select tests.keep('loner', tests.person('sem.escritorio'));
create temp table kept (k text primary key, v jsonb);
grant select, insert on kept to public;

insert into core.person_settings (user_id, whatsapp) values
  (tests.id('person_a'), '5562911110001'), (tests.id('person_b'), '5562911110002');
insert into core.bar_registrations (user_id, uf, number) values
  (tests.id('person_a'), 'GO', '10001'), (tests.id('person_b'), 'GO', '10002');

-- ---------- What the person takes away ----------

select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.my_data() $$, '42501', 'no_session', 'taking the data asks for the second factor');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
insert into kept select 'a', api.my_data();
select tests.sign_out();
select is((select v -> 'conta' ->> 'email' from kept where k = 'a'), 'pessoa.a@exemplo.test', 'the account');
select is((select v -> 'preferencias' ->> 'whatsapp' from kept where k = 'a'), '5562911110001', 'the preferences');
select is((select v -> 'oab' -> 0 ->> 'numero' from kept where k = 'a'), '10001', 'the bar');
select is((select v -> 'escritorio' ->> 'nome' from kept where k = 'a'), 'Escritório de Teste A', 'the firm they are in');
select ok((select jsonb_array_length(v -> 'entradas') > 0 from kept where k = 'a'), 'their entries');
select ok((select v::text not like '%pessoa.b%' and v::text not like '%10002%' and v::text not like '%Teste B%'
           from kept where k = 'a'), 'and nothing of another person or firm');
select is(
  (select count(*)::int from ops.audit_events where action = 'core.data_exported' and actor_id = tests.id('person_a')),
  1, 'on the record'
);
select tests.sign_in(tests.id('loner'));
insert into kept select 'loner', api.my_data();
select tests.sign_out();
select is((select v -> 'escritorio' from kept where k = 'loner'), 'null'::jsonb, 'a person of no firm takes theirs too');

-- ---------- The request ----------

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.ask_my_deletion('') $$, '22023', 'owner_transfers_first', 'the titular of a firm with people hands it over first');
select is((api.my_data_request() ->> 'owns_others')::boolean, true, 'and the page says it before');
select tests.sign_out();
select tests.sign_in(tests.id('operator'));
select throws_ok($$ select api.ask_my_deletion('') $$, '42501', 'act_operator', 'an operator is not deleted by request');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select is((api.my_data_request() ->> 'goes')::boolean, true, 'alone in the firm, the firm goes too');
select is(api.ask_my_deletion('Vou fechar o escritório'), 'asked', 'the person asks');
select is(api.ask_my_deletion('De novo'), 'already_open', 'once');
select is(api.my_data_request() -> 'request' ->> 'state', 'open', 'and reads that it waits');
select tests.sign_out();
select is(
  (select due_at from core.person_data_requests where user_id = tests.id('person_a')),
  now() + interval '15 days', 'the answer has its day'
);
select is((select count(*)::int from ops.alerts where kind = 'deletion_asked'), 1, 'the operators hear of it');
select is(
  (select run_at from ops.jobs where kind = 'core.data_request_due'), now() + interval '12 days',
  'and will again, three days before'
);

select tests.sign_in(tests.id('person_a'));
select is(api.withdraw_my_deletion(), 'withdrawn', 'the person gives up');
select is(api.withdraw_my_deletion(), 'none', 'once');
select is(api.my_data_request() -> 'request', 'null'::jsonb, 'and nothing waits');
select is(api.ask_my_deletion(null), 'asked', 'then asks again');
select tests.sign_out();
select is((select note from core.person_data_requests where state = 'withdrawn'), null, 'what was written on the one given up is gone');

-- ---------- The reminder ----------

select tests.keep('request', (select id from core.person_data_requests where state = 'open'));
select tests.as_worker();
select is(worker.data_request_due(tests.id('request')), 'not_due', 'before its instant, nothing');
select tests.sign_out();
update core.person_data_requests set remind_at = now() where id = tests.id('request');
delete from ops.jobs where kind = 'core.data_request_due';
select is(worker.reconcile_data_request_due(), 1, 'a reminder whose job was lost is asked again');
select tests.as_worker();
select is(worker.data_request_due(tests.id('request')), 'reminded', 'at its instant the operators hear of it');
select is(worker.data_request_due(tests.id('request')), 'nothing', 'once');
select tests.sign_out();
select is((select count(*)::int from ops.alerts where kind = 'deletion_due'), 1, 'by an alert');

-- ---------- The operator answers ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from admin.data_requests() $$, '42501', null, 'a person reads no list of requests');
select throws_ok(format('select admin.decline_deletion(%L, %L)', tests.id('request'), 'Não agora mesmo'), '42501', null, 'nor answers one');
select tests.sign_out();
select tests.as_operator('aal1');
select throws_ok($$ select * from admin.data_requests() $$, '42501', 'not_operator', 'nor an operator without the second factor');
select tests.sign_out();

select tests.as_operator();
select results_eq(
  $$ select email, state, goes from admin.data_requests() $$,
  $$ values ('pessoa.a@exemplo.test', 'open', true) $$,
  'the operator reads who asked, and that the firm would go'
);
select is((admin.platform_numbers() ->> 'data_requests')::int, 1, 'and the overview counts it');
select throws_ok(format('select admin.decline_deletion(%L, %L)', tests.id('request'), 'Não'), '22023', 'answer_invalid', 'an answer says why');
select lives_ok(format('select admin.decline_deletion(%L, %L)', tests.id('request'), 'Falta encerrar a assinatura do escritório.'), 'the operator answers');
select throws_ok(format('select admin.decline_deletion(%L, %L)', tests.id('request'), 'Falta encerrar a assinatura.'), 'P0002', 'request_closed', 'once');
select tests.sign_out();
select results_eq(
  $$ select message_key, link from msg.notifications where user_id = tests.id('person_a') $$,
  $$ values ('identidade.bell.deletion_declined', '/settings/seus-dados') $$,
  'the person is told on the bell'
);
select tests.as_worker();
select results_eq(
  format('select email::text, answer from worker.data_request_email(%L)', tests.id('request')),
  $$ values ('pessoa.a@exemplo.test', 'Falta encerrar a assinatura do escritório.') $$,
  'and by e-mail, with the words'
);
select tests.sign_out();
select ok(
  (select bool_and(metadata::text not like '%assinatura%') from ops.audit_events where action = 'admin.deletion_declined'),
  'the trail keeps that it was answered, not the words'
);

-- ---------- The operator deletes ----------

select tests.sign_in(tests.id('colleague'));
select is(api.ask_my_deletion('Saí da profissão'), 'asked', 'a colleague asks');
select tests.sign_out();
select tests.keep('request', (select id from core.person_data_requests where state = 'open'));
select tests.as_operator();
select is(
  admin.delete_account(tests.id('colleague'), 'colega.b@exemplo.test', 'Pediu a exclusão da conta') ->> 'outcome',
  'deleted', 'the operator deletes the account'
);
select tests.sign_out();
select results_eq(
  format('select state, user_id, note from core.person_data_requests where id = %L', tests.id('request')),
  $$ values ('done', null::uuid, null::text) $$,
  'the request is done and says nothing of anyone'
);
select is(
  (select params ->> 'to' from ops.outbound_notices where kind = 'core.account_deleted'),
  'colega.b@exemplo.test', 'the person is told by e-mail'
);
select worker.notice_sending((select id from ops.outbound_notices where kind = 'core.account_deleted'));
select worker.notice_done((select id from ops.outbound_notices where kind = 'core.account_deleted'), 'sent');
select is(
  (select params from ops.outbound_notices where kind = 'core.account_deleted'),
  '{}'::jsonb, 'whose address leaves the notice once it is sent'
);
select is((select count(*)::int from core.firms where id = tests.id('firm_b')), 1, 'and the firm stays');

select * from finish();
