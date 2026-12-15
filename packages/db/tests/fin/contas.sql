-- The bills and the reminders of payment (docs/PLANO.md F10; FI-023 to FI-040, FI-A03), with two firms: a bill is
-- written by hand with its kind's category and repeated monthly; what waits of it follows it (a bill to pay shows seven
-- days before its day; a late bill to receive is a person's to charge or inform only while the reminders are off or
-- after they ended, FI-A03); the reminders' switch is only who manages the firm account's; a step is kept once and
-- goes only through the official number, skipped with why when it cannot (no client, no WhatsApp), and a message that
-- failed for certain marks it failed (FI-037); the end of the ladder tells who decides once; a payment by hand pays
-- the whole, a part, or a part with a discount, its fine and interest apart; a renegotiation adds up to what is owed;
-- a write-off is only who configures the books'; how the client pays is checked; old bills brought open once and are
-- undone with the paid ones kept; a series writes its bill once and stops with its bills; the books' documents and
-- readings only to who reads the books; and firm B reads nothing of firm A's bills.
select plan(68);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('control_a', tests.person('controladoria.a'));
select tests.member(tests.id('firm_a'), tests.id('control_a'), 'controladoria');

insert into core.people (org_id, full_name, phone) values (tests.id('firm_a'), 'Ana Autora Teste', '62999990001')
returning tests.keep('ana', id);
insert into core.people (org_id, full_name) values (tests.id('firm_a'), 'Caio Sem Telefone Teste')
returning tests.keep('caio', id);
insert into cases.cases (org_id, number, origin, opened_by, is_test)
values (tests.id('firm_a'), 1, 'hand', tests.id('person_a'), true)
returning tests.keep('case_1', id);
insert into cases.parties (case_id, org_id, person_id, role, position)
values (tests.id('case_1'), tests.id('firm_a'), tests.id('ana'), 'author', 1);
insert into msg.numbers (org_id, provider, phone_number_id, display_phone)
values (tests.id('firm_a'), 'simulator', 'sim-contas-a', '5562900000101')
returning tests.keep('number_a', id);

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 60);
select tests.keep('bank_a', api.fin_account_save(null, '{"kind": "bank", "name": "Conta principal"}'::jsonb));
select api.fin_access_set(tests.id('control_a'), 'operate');
select tests.keep('cat_rent', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.aluguel'));
select tests.keep('cat_fees', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'receita.contratuais'));

-- ---------- A bill by hand ----------

select throws_ok(format($$ select api.fin_bill_save(null, '{"direction": "pay", "cents": "1000", "due_on": "%s",
  "counterparty": "Imobiliária Teste", "category_id": "%s"}'::jsonb) $$, current_setting('tests.today'),
  tests.id('cat_fees')), '22023', 'category', 'a bill to pay takes an expense''s category, never an income''s');
select throws_ok(format($$ select api.fin_bill_save(null, '{"direction": "pay", "cents": "0", "due_on": "%s",
  "counterparty": "Imobiliária Teste"}'::jsonb) $$, current_setting('tests.today')), '22023', 'cents',
  'a bill has a value');
select throws_ok(format($$ select api.fin_bill_save(null, '{"direction": "pay", "cents": "1000", "due_on": "%s"}'::jsonb) $$,
  current_setting('tests.today')), '22023', 'counterparty', 'a bill says who or what');
select is(jsonb_array_length(api.fin_bill_save(null, jsonb_build_object('direction', 'pay', 'cents', '250000',
  'due_on', current_setting('tests.today')::date + 3, 'counterparty', 'Imobiliária Teste', 'category_id',
  tests.id('cat_rent'), 'repeat', '3')) -> 'ids'), 3, 'a bill repeated monthly is one bill a month');
select is((select array_agg(series_index::text || '/' || series_total order by due_on) from fin.bills
           where org_id = tests.id('firm_a') and counterparty = 'Imobiliária Teste'),
  array['1/3', '2/3', '3/3'], 'each numbered');
select tests.keep('rent_1', (select id from fin.bills where org_id = tests.id('firm_a')
                             and counterparty = 'Imobiliária Teste' and series_index = 1));
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'fin.bill_saved' and org_id = tests.id('firm_a')),
  1, 'on the record once');

-- ---------- What waits of a bill to pay ----------

select is((select shows_from from ops.attention where kind = 'fin.conta_a_pagar' and subject_id = tests.id('rent_1')::text),
  private.brasilia_start(current_setting('tests.today')::date + 3 - 7),
  'a bill to pay shows seven days before its day');
select is((select due_at from ops.attention where kind = 'fin.conta_a_pagar' and subject_id = tests.id('rent_1')::text),
  private.brasilia_start(current_setting('tests.today')::date + 3), 'and is due on its day');

-- ---------- The reminders' switch, and what waits of a late bill to receive (FI-A03) ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('fee_late', ((api.fin_bill_save(null, jsonb_build_object('direction', 'receive', 'cents', '85000',
  'due_on', current_setting('tests.today')::date - 2, 'description', 'Parcela dos honorários', 'case_id',
  tests.id('case_1'), 'category_id', tests.id('cat_fees'))) -> 'ids') ->> 0)::uuid);
select tests.sign_out();
select ok(exists (select 1 from ops.attention where kind = 'fin.a_cobrar' and subject_id = tests.id('fee_late')::text),
  'with the reminders off, a late bill to receive is a person''s to charge or inform');
select is((select remind_next_at from fin.bills where id = tests.id('fee_late')), null::timestamptz,
  'and no reminder waits');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.fin_reminders_set(true) $$, '42501', 'not_allowed',
  'only who manages the firm account turns the reminders on');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select is(api.fin_reminders_set(true), true, 'who manages turns them on');
select tests.sign_out();
select ok(not exists (select 1 from ops.attention where kind = 'fin.a_cobrar' and subject_id = tests.id('fee_late')::text),
  'with the reminders running, the late bill is no person''s task (FI-A03)');
select ok((select remind_next_at <= now() from fin.bills where id = tests.id('fee_late')),
  'every open bill to receive is looked at by the rule now');
select ok(exists (select 1 from ops.jobs where kind = 'fin.bill_reminder' and key = tests.id('fee_late')::text),
  'and its work is enqueued at that instant');

-- ---------- A step of the ladder ----------

select tests.as_worker();
select is(worker.bill_reminder_target(tests.id('fee_late')) -> 'client' ->> 'first_name', 'Ana',
  'the bill reminds its case''s client');
select is(worker.bill_reminder_write(tests.id('fee_late'), 'due', 'Olá, Ana. O escritório lembra do pagamento.',
  current_setting('tests.today')::date + 5, 'cobranca-v1'), 'no_way_to_pay',
  'with no way to pay, the step is skipped with why');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.fin_payment_info_save('{"pix_kind": "cpf", "pix_key": "123.456.789-00"}'::jsonb) $$,
  '22023', 'pix_key', 'a Pix key of a CPF is checked by its digits');
select lives_ok($$ select api.fin_payment_info_save('{"pix_kind": "cpf", "pix_key": "123.456.789-09",
  "beneficiary": "Escritório de Teste A"}'::jsonb) $$, 'who configures the books says how the client pays');
select tests.sign_out();
select is((select pix_key from fin.firm_settings where org_id = tests.id('firm_a')), '12345678909',
  'kept as the bank''s app takes it');

select tests.as_worker();
select is(worker.bill_reminder_write(tests.id('fee_late'), 'due', 'Olá, Ana. O escritório lembra do pagamento.',
  current_setting('tests.today')::date + 5, 'cobranca-v1'), 'kept', 'a step is kept once, whatever came of it');
select is(worker.bill_reminder_write(tests.id('fee_late'), 'before',
  'Olá, Ana. O escritório Escritório de Teste A lembra do pagamento de parcela dos honorários.',
  current_setting('tests.today')::date + 5, 'cobranca-v1'), 'sent',
  'with a way to pay and the simulator, a test case''s reminder goes at once');
select tests.sign_out();
select is((select state from ops.outbound_notices where kind = 'fin.bill_reminder' and subject_id = tests.id('fee_late')::text
           and occurrence = 'before'), 'sending', 'the step is kept as going');
select ok(exists (select 1 from msg.messages m join ops.outbound_notices o on o.id = m.notice_id
                  where o.kind = 'fin.bill_reminder' and o.subject_id = tests.id('fee_late')::text
                    and m.author = 'onejur' and m.state = 'queued'),
  'as OneJur''s message in the client''s conversation, through the outbox');
select ok(exists (select 1 from ops.jobs j join msg.messages m on j.key = m.id::text
                  join ops.outbound_notices o on o.id = m.notice_id
                  where j.kind = 'msg.send' and o.subject_id = tests.id('fee_late')::text), 'sent by msg.send');
select is((select remind_next_at from fin.bills where id = tests.id('fee_late')),
  ((current_setting('tests.today')::date + 5) + interval '8 hours') at time zone 'America/Sao_Paulo',
  'the bill waits for the next step at its day''s first hour');
update msg.messages set state = 'failed', error_code = 'blocked'
where notice_id = (select id from ops.outbound_notices where kind = 'fin.bill_reminder'
                   and subject_id = tests.id('fee_late')::text and occurrence = 'before');
select is((select state from ops.outbound_notices where kind = 'fin.bill_reminder' and subject_id = tests.id('fee_late')::text
           and occurrence = 'before'), 'failed', 'a message that failed for certain marks its step failed (FI-037)');
select tests.as_worker();
select is(worker.bill_reminder_write(tests.id('fee_late'), 'after', null, null, 'cobranca-v1'), 'quiet',
  'the end of the ladder with nothing gone tells nobody');
select tests.sign_out();
select ok(exists (select 1 from ops.attention where kind = 'fin.a_cobrar' and subject_id = tests.id('fee_late')::text),
  'and the bill becomes a person''s to charge or inform (FI-A03)');
select ok(not exists (select 1 from ops.attention where kind = 'fin.lembretes_terminaram'
                      and subject_id = tests.id('fee_late')::text), 'with no line for who decides');

-- A second bill whose reminder went: its end tells who decides, once.
select tests.sign_in(tests.id('person_a'));
select tests.keep('fee_told', ((api.fin_bill_save(null, jsonb_build_object('direction', 'receive', 'cents', '50000',
  'due_on', current_setting('tests.today')::date - 8, 'description', 'Reembolso de custas', 'case_id',
  tests.id('case_1'))) -> 'ids') ->> 0)::uuid);
select tests.sign_out();
select tests.as_worker();
select is(worker.bill_reminder_write(tests.id('fee_told'), 'due', 'Olá, Ana. O escritório lembra do pagamento.',
  null, 'cobranca-v1'), 'sent', 'a reminder goes');
select is(worker.bill_reminder_write(tests.id('fee_told'), 'after', null, null, 'cobranca-v1'), 'told',
  'its end tells who decides');
select tests.sign_out();
select is((select count(*)::int from msg.notifications where source_key = 'fin.bill_reminders_ended:' || tests.id('fee_told')),
  1, 'on the bell of who decides, once per bill');
select ok(exists (select 1 from ops.attention where kind = 'fin.lembretes_terminaram'
                  and subject_id = tests.id('fee_told')::text), 'and on their home');
select tests.as_worker();
select is(worker.bill_reminder_write(tests.id('fee_told'), 'after', null, null, 'cobranca-v1'), 'kept',
  'never told twice');
select tests.sign_out();

-- A bill with no client: its steps wait for one.
select tests.sign_in(tests.id('person_a'));
select tests.keep('loose', ((api.fin_bill_save(null, jsonb_build_object('direction', 'receive', 'cents', '30000',
  'due_on', current_setting('tests.today')::date + 2, 'counterparty', 'Caio Sem Telefone Teste')) -> 'ids') ->> 0)::uuid);
select tests.sign_out();
select tests.as_worker();
select is(worker.bill_reminder_write(tests.id('loose'), 'before', 'Olá. O escritório lembra do pagamento de uma conta.',
  null, 'cobranca-v1'), 'no_client', 'a bill with no client skips its step');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((api.fin_bill(tests.id('loose')) -> 'reminder' -> 'proposal' ->> 'name'), 'Caio Sem Telefone Teste',
  'OneJur proposes the only person of the firm with the bill''s name');
select api.fin_bill_reminder_set(tests.id('loose'), jsonb_build_object('person_id', tests.id('caio')));
select tests.sign_out();
select ok(not exists (select 1 from ops.outbound_notices where kind = 'fin.bill_reminder'
                      and subject_id = tests.id('loose')::text and reason = 'no_client'),
  'a step skipped for want of a client is forgotten once the bill has one');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.fin_bill_reminder_set(%L, %L::jsonb)', tests.id('loose'),
  '{"pay_link": "http://exemplo.test/boleto"}'), '22023', 'pay_link', 'a bill''s own link is only https');
select lives_ok(format('select api.fin_bill_reminder_set(%L, %L::jsonb)', tests.id('loose'),
  '{"pay_link": "https://banco.exemplo.test/boleto/1"}'), 'and an https link of the bill is kept');
select tests.sign_out();
select tests.as_worker();
select is(worker.bill_reminder_write(tests.id('loose'), 'before', 'Olá, Caio. O escritório lembra do pagamento.',
  null, 'cobranca-v1'), 'no_phone', 'a client with no WhatsApp skips the step');
select tests.sign_out();

-- ---------- A payment by hand ----------

select tests.sign_in(tests.id('control_a'));
select throws_ok(format('select api.fin_bill_pay(%L, %L::jsonb)', tests.id('rent_1'), jsonb_build_object(
  'account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.today'), 'cents', '200000', 'way', 'whole')),
  '22023', 'cents', 'a whole payment pays at least what is owed');
select lives_ok(format('select api.fin_bill_pay(%L, %L::jsonb)', tests.id('rent_1'), jsonb_build_object(
  'account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.today'), 'cents', '253500', 'way', 'whole',
  'fine_cents', '2500', 'interest_cents', '1000')), 'who enters pays a bill with what came above it split');
select is((select status || ' ' || paid_cents from fin.bills where id = tests.id('rent_1')), 'paid 250000',
  'the bill is paid');
select is((select concat_ws(' ', extra_cents, fine_cents, interest_cents, split_by) from fin.bill_payments
           where bill_id = tests.id('rent_1')), '3500 2500 1000 person', 'its fine and interest apart, said by a person');
select is((select -e.cents from fin.entries e join fin.bill_payments p on p.entry_id = e.id
           where p.bill_id = tests.id('rent_1')), 253500::bigint, 'through an expense of the books');
select ok(not exists (select 1 from ops.attention where kind = 'fin.conta_a_pagar' and subject_id = tests.id('rent_1')::text),
  'a paid bill waits for nothing');
select lives_ok(format('select api.fin_bill_pay(%L, %L::jsonb)', tests.id('fee_told'), jsonb_build_object(
  'account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.today'), 'cents', '20000', 'way', 'part',
  'category_id', tests.id('cat_fees'))), 'a part of a bill is received');
select is((select status || ' ' || paid_cents from fin.bills where id = tests.id('fee_told')), 'open 20000',
  'and the bill stays open for the rest');
select lives_ok(format('select api.fin_bill_pay(%L, %L::jsonb)', tests.id('fee_told'), jsonb_build_object(
  'account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.today'), 'cents', '25000', 'way', 'discount')),
  'a part with the rest let go');
select is((select status from fin.bills where id = tests.id('fee_told')), 'paid', 'pays the bill');

-- ---------- Renegotiate, cancel, write off ----------

select throws_ok(format('select api.fin_bill_renegotiate(%L, %L::jsonb, %L)', tests.id('fee_late'),
  jsonb_build_array(jsonb_build_object('cents', '40000', 'due_on', current_setting('tests.today')::date + 10),
                    jsonb_build_object('cents', '40000', 'due_on', current_setting('tests.today')::date + 40)),
  'Acordo com o cliente'), '22023', 'parts_sum', 'the parts add up to what is owed');
select is(jsonb_array_length(api.fin_bill_renegotiate(tests.id('fee_late'),
  jsonb_build_array(jsonb_build_object('cents', '40000', 'due_on', current_setting('tests.today')::date + 10),
                    jsonb_build_object('cents', '45000', 'due_on', current_setting('tests.today')::date + 40)),
  'Acordo com o cliente') -> 'ids'), 2, 'a bill renegotiated in parts');
select is((select status from fin.bills where id = tests.id('fee_late')), 'renegotiated', 'kept as renegotiated');
select ok(not exists (select 1 from ops.attention where subject_id = tests.id('fee_late')::text),
  'and waits for nothing more');
select throws_ok(format('select api.fin_bill_close(%L, %L, %L)', tests.id('loose'), 'write_off', 'Não vai pagar'),
  '42501', 'not_allowed', 'only who configures the books writes a bill off');
select lives_ok(format('select api.fin_bill_close(%L, %L, %L)', tests.id('loose'), 'cancel', 'Lançada por engano'),
  'who enters cancels a bill with the reason');
select tests.sign_out();

-- ---------- Old bills brought, and undone ----------

select tests.sign_in(tests.id('control_a'));
select tests.keep('batch', (api.fin_bills_import(null, 'contas.csv', jsonb_build_array(
  jsonb_build_object('line', 1, 'key', 'l:' || repeat('a', 48), 'direction', 'pay', 'counterparty', 'Energia Teste',
    'cents', '18990', 'due_on', current_setting('tests.today')::date + 4, 'competence_on',
    current_setting('tests.today')::date, 'category', 'Energia, água e internet'),
  jsonb_build_object('line', 2, 'key', 'l:' || repeat('b', 48), 'direction', 'receive', 'counterparty', 'Cliente Teste',
    'cents', '50000', 'due_on', current_setting('tests.today')::date - 30, 'competence_on',
    current_setting('tests.today')::date - 30),
  jsonb_build_object('line', 3, 'problem', 'no_value'))) ->> 'batch')::uuid);
select is((select category_id from fin.bills where origin_key = 'import:' || repeat('a', 48)),
  (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.utilidades'),
  'a category by its exact name');
select is((api.fin_bills_import(null, 'contas.csv', jsonb_build_array(
  jsonb_build_object('line', 1, 'key', 'l:' || repeat('a', 48), 'direction', 'pay', 'counterparty', 'Energia Teste',
    'cents', '18990', 'due_on', current_setting('tests.today')::date + 4, 'competence_on',
    current_setting('tests.today')::date))) ->> 'exists')::int, 1, 'the same file twice opens nothing twice');
select lives_ok(format('select api.fin_bill_pay(b.id, %L::jsonb) from fin.bills b where b.origin_key = %L',
  jsonb_build_object('account_id', tests.id('bank_a'), 'paid_on', current_setting('tests.today'), 'cents', '10000',
    'way', 'part', 'category_id', tests.id('cat_fees')), 'import:' || repeat('b', 48)), 'a part of an old bill is paid');
select is(api.fin_bills_import_undo(tests.id('batch'), 'Planilha errada'), '{"kept": 1, "reverted": 1}'::jsonb,
  'undone, the open bill with nothing paid is cancelled and the paid one kept');
select tests.sign_out();

-- ---------- A series ----------

select tests.as_worker();
select is(worker.fin_series_write(tests.id('firm_a'), jsonb_build_array(jsonb_build_object('direction', 'pay',
  'match_key', 'provedor-teste', 'counterparty', 'Provedor Teste', 'category_id', tests.id('cat_rent'), 'cents', 9900,
  'day', 10, 'first_due', current_setting('tests.today')::date + 5)), '[]'::jsonb, 'serie-v1'),
  '{"bills": 1, "series": 1}'::jsonb, 'a series is made with its first bill');
select is(worker.fin_series_write(tests.id('firm_a'), jsonb_build_array(jsonb_build_object('direction', 'pay',
  'match_key', 'provedor-teste', 'counterparty', 'Provedor Teste', 'cents', 9900, 'day', 10,
  'first_due', current_setting('tests.today')::date + 5)), '[]'::jsonb, 'serie-v1'),
  '{"bills": 0, "series": 0}'::jsonb, 'once');
select tests.sign_out();
select tests.sign_in(tests.id('control_a'));
select is(api.fin_series_stop((select id from fin.series where org_id = tests.id('firm_a')), 'Mudamos de provedor'), 1,
  'a series stopped cancels its open bills');

-- ---------- The list, and who reads what ----------

select is((select count(*)::int from api.fin_bills('pagas', null, 'vencimento', 1, 100)), 2,
  'the paid view lists the paid bills');
select is((select pagas from api.fin_bill_counts(null)), 2::bigint, 'and its count says as many');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select is((select count(*)::int from api.fin_bills('pagar', null, 'vencimento', 1, 100)), 0,
  'a person at the cases'' costs reads no bill');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is(api.fin_bill(tests.id('rent_1')), null::jsonb, 'firm B reads nothing of firm A''s bills');
select tests.sign_out();

select * from finish();
