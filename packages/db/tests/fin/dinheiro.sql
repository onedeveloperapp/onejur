-- The books' part of a case's fees and costs and the clients' money (docs/PLANO.md F10; FI-033, FI-041 to FI-066,
-- FI-090), with two firms: who decides confirms the fee terms, archived when replaced; a case in court with no fees
-- waits for them, and fees from the terms are written once as bills; a payment of a fee owes the client's receipt and a
-- colleague's share, both undone with the payment (the receipt voided and its document revoked); a receipt the firm
-- keeps for a person waits for "Emitir"; an alvará registered as received makes its release, and its split is recorded
-- only when it adds up to what arrived; a part held is decided by a sócio, a part passed on owes its statement of
-- account; the statement read by OneJur records an alvará and a part passed on, and cancelling the entry undoes them;
-- what the firm kept of a release becomes its revenue and settles the success fee; a case's costs are read by anybody
-- of the firm, its fees only by who reads the books; a person's money that waits keeps their data; and firm B reaches
-- nothing of firm A's.
select plan(83);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('control_a', tests.person('controladoria.a'));
select tests.member(tests.id('firm_a'), tests.id('control_a'), 'controladoria');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 30);
select tests.keep('bank_a', api.fin_account_save(null, '{"kind": "bank", "name": "Conta principal"}'::jsonb));
select api.fin_access_set(tests.id('control_a'), 'operate');
select api.fin_access_set(tests.id('lawyer_a'), 'view');
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select set_config('tests.link', api.client_link_make(tests.id('case_a'))::text, true);
select tests.sign_out();
select set_config('app.actor', '', true);
select tests.keep('party_a', (select id from cases.parties where case_id = tests.id('case_a')));
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a')));
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'filing', 'filed')
returning tests.keep('lawsuit_a', id);
insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
values (tests.id('lawsuit_a'), tests.id('firm_a'), tests.id('party_a'), 'adult');
update cases.cases set stage = 'filed' where id = tests.id('case_a');

-- ---------- The fee terms and a case's fees ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.fin_fee_terms_save('{"success_percent": "30"}'::jsonb) $$, '42501', 'not_allowed',
  'only who decides for the firm confirms how it charges');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.fin_fee_terms_save('{"installments": "2"}'::jsonb) $$, '22023', 'installments',
  'an installment count asks its value');
select lives_ok($$ select api.fin_fee_terms_save('{"success_percent": "20"}'::jsonb) $$, 'terms for every case');
select tests.keep('terms_area', api.fin_fee_terms_save(jsonb_build_object('area_id', tests.id('area_a'),
  'entry_cents', '100000', 'installments', '2', 'installment_cents', '50000', 'success_percent', '30',
  'hearing_cents', '40000', 'late_fine_percent', '2', 'late_interest_percent', '1')));
select lives_ok(format($$ select api.fin_fee_terms_save(jsonb_build_object('area_id', %L, 'entry_cents', '100000',
  'installments', '2', 'installment_cents', '50000', 'success_percent', '30', 'hearing_cents', '40000')) $$,
  tests.id('area_a')), 'the terms of an area confirmed again');
select is((select count(*)::int from fin.fee_terms where org_id = tests.id('firm_a') and area_id = tests.id('area_a')
           and archived_at is not null), 1, 'the terms they replace are archived, never deleted');
select is(api.fin_money_settings() -> 'modules' -> 0 ->> 'name', 'Direito do Passageiro',
  'a module the firm has is offered for the terms by its name, never its key');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(coalesce(jsonb_array_length(api.fin_money_settings() -> 'modules'), 0), 0,
  'another firm reads none of the first firm''s modules');
select tests.sign_out();
select is((private.finance_terms_for(tests.id('case_a'))).area_id, tests.id('area_a'),
  'a case takes the terms of its area over those of every case');

select is((select count(*)::int from private.attention_fin_fees_missing() where subject_id = tests.id('case_a')::text),
  1, 'a case in court with no fees waits for them');

select tests.sign_in(tests.id('lawyer_a'));
select is(api.fin_case_fees_save(tests.id('case_a'), '{"from_terms": "true"}'::jsonb), 'terms',
  'a lawyer who reads the books sets a case''s fees from the terms');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'fin.honorarios_faltando'
           and subject_id = tests.id('case_a')::text), 0, 'and the case waits for fees no more');
select is((select count(*)::int from ops.jobs where kind = 'fin.fees_on_contract' and key = tests.id('case_a')::text),
  1, 'and OneJur writes its bills by the worker');

select is(worker.fin_fees_save(tests.id('case_a'), null, jsonb_build_array(
  jsonb_build_object('key', 'entrada', 'what', 'entrada', 'cents', 100000, 'dueOn', current_setting('tests.today')::date + 7,
    'competenceOn', current_setting('tests.today')::date + 7, 'index', null, 'total', null),
  jsonb_build_object('key', 'parcela:1', 'what', 'parcela', 'cents', 50000, 'dueOn', current_setting('tests.today')::date + 30,
    'competenceOn', current_setting('tests.today')::date + 30, 'index', 1, 'total', 2),
  jsonb_build_object('key', 'parcela:2', 'what', 'parcela', 'cents', 50000, 'dueOn', current_setting('tests.today')::date + 60,
    'competenceOn', current_setting('tests.today')::date + 60, 'index', 2, 'total', 2)), 'honorarios-v1'), 3,
  'the fees become three bills to receive of the case');
select is(worker.fin_fees_save(tests.id('case_a'), null, '[{"key": "entrada", "what": "entrada", "cents": 1,
  "dueOn": "2099-01-01", "competenceOn": "2099-01-01"}]'::jsonb, 'honorarios-v1'), 0, 'written once');
select results_eq($$ select origin_key, source, by_one, counterparty from fin.bills
                     where case_id = tests.id('case_a') order by due_on $$,
  format($$ values ('fees:%1$s:entrada', 'fees', true, 'Maria da Silva Teste'),
                   ('fees:%1$s:parcela:1', 'fees', true, 'Maria da Silva Teste'),
                   ('fees:%1$s:parcela:2', 'fees', true, 'Maria da Silva Teste') $$, tests.id('case_a')),
  'each keyed by the case and what it is, of the case''s client, as OneJur''s');
select is((select count(*)::int from ops.work_ledger where kind = 'fin.fees_written' and case_id = tests.id('case_a')), 1,
  'on OneJur''s ledger');
select tests.sign_out();

-- ---------- A colleague's split, the receipt, and undoing the payment ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.fin_fee_split_save(%L, '{"name": "Colega Teste", "document": "11111111111",
  "bar_registration": "GO 12345", "percent": "10"}'::jsonb) $$, tests.id('case_a')), '22023', 'document',
  'a colleague is named by a document that checks');
select throws_ok(format($$ select api.fin_fee_split_save(%L, '{"name": "Colega Teste", "document": "52998224725",
  "bar_registration": "sem inscrição", "percent": "10"}'::jsonb) $$, tests.id('case_a')), '22023', 'bar_registration',
  'nobody without a registration at the bar divides fees');
select tests.keep('split_a', api.fin_fee_split_save(tests.id('case_a'), '{"name": "Colega Teste",
  "document": "529.982.247-25", "bar_registration": "OAB/GO 12345", "percent": "10"}'::jsonb));
select is((select bar_registration from fin.fee_splits where id = tests.id('split_a')), 'GO 12345',
  'the registration kept as the bar writes it');
select throws_ok(format($$ select api.fin_fee_split_save(%L, '{"name": "Outro Colega", "document": "11144477735",
  "bar_registration": "GO 999", "percent": "90"}'::jsonb) $$, tests.id('case_a')), '22023', 'percent',
  'the splits of a case stay under 100 together');
select tests.sign_out();

select tests.keep('entry_bill', (select id from fin.bills where origin_key = 'fees:' || tests.id('case_a') || ':entrada'));
insert into fin.entries (org_id, account_id, kind, cents, category_id, case_id, occurred_on, competence_on, created_by)
values (tests.id('firm_a'), tests.id('bank_a'), 'income', 100000,
  private.finance_category(tests.id('firm_a'), 'receita.contratuais'), tests.id('case_a'),
  current_setting('tests.today')::date, date_trunc('month', current_setting('tests.today')::date), tests.id('control_a'))
returning tests.keep('entry_paid', id);
select tests.keep('payment', private.finance_bill_pay(tests.id('entry_bill'), tests.id('entry_paid'),
  current_setting('tests.today')::date, 100000));
select results_eq($$ select kind, payer, cents, about, status, requested_at is not null from fin.client_papers
                     where payment_id = tests.id('payment') $$,
  $$ values ('recibo', 'Maria da Silva Teste', 100000::bigint, '@fees:entrada', 'owed', true) $$,
  'a fee received owes the client''s receipt, asked of OneJur where the firm lets it');
select tests.keep('receipt', (select id from fin.client_papers where payment_id = tests.id('payment')));
select is((select count(*)::int from ops.jobs where kind = 'fin.issue_client_paper' and key = tests.id('receipt')::text),
  1, 'and issued by the worker on the render lane');
select results_eq(format($$ select direction, cents, source, status from fin.bills where origin_key = 'split:%s:%s' $$,
                         tests.id('payment'), tests.id('split_a')),
  $$ values ('pay', 10000::bigint, 'split', 'open') $$, 'the colleague is owed their percent, a bill to pay');

select is(worker.fin_paper_target(tests.id('receipt')) ->> 'payer', 'Maria da Silva Teste',
  'the worker reads what the receipt says');
select tests.keep('receipt_file', (select file_id from worker.fin_paper_reserve(tests.id('receipt'), 1000)));
select worker.file_measured(tests.id('receipt_file'), repeat('a', 64), 1000, 'application/pdf', 1);
select is(worker.fin_paper_issued(tests.id('receipt'), tests.id('receipt_file'), 'ABCDEFGHJKMN', 'Recibo do caso nº 1'),
  'issued', 'the receipt is issued as the firm''s document');
select is(worker.fin_paper_issued(tests.id('receipt'), tests.id('receipt_file'), 'ABCDEFGHJKMP', 'Recibo do caso nº 1'),
  'gone', 'once, whatever the tries');
select is((select kind || ':' || state from docs.issued_documents where code = 'ABCDEFGHJKMN'), 'recibo:issued',
  'with its public code');
select is((select count(*)::int from ops.work_ledger where kind = 'fin.receipt_issued'), 1, 'on OneJur''s ledger');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select lives_ok(format('select api.fin_entry_cancel(%L, %L)', tests.id('entry_paid'), 'Foi engano'),
  'the entry that paid the fee is cancelled');
select tests.sign_out();
select is((select status from fin.client_papers where id = tests.id('receipt')), 'void', 'its receipt is voided');
select is((select state from docs.issued_documents where code = 'ABCDEFGHJKMN'), 'revoked',
  'and its document revoked, as /verificar says');
select is((select status from fin.bills where origin_key = 'split:' || tests.id('payment') || ':' || tests.id('split_a')),
  'cancelled', 'and the colleague''s share nobody paid is cancelled');

-- ---------- A receipt the firm keeps for a person ----------

select tests.sign_in(tests.id('person_a'));
select api.set_autonomy('client_receipt', 'approval');
select tests.sign_out();
select tests.keep('bill_two', (select id from fin.bills where origin_key = 'fees:' || tests.id('case_a') || ':parcela:1'));
insert into fin.entries (org_id, account_id, kind, cents, category_id, case_id, occurred_on, competence_on)
values (tests.id('firm_a'), tests.id('bank_a'), 'income', 50000,
  private.finance_category(tests.id('firm_a'), 'receita.contratuais'), tests.id('case_a'),
  current_setting('tests.today')::date, date_trunc('month', current_setting('tests.today')::date))
returning tests.keep('entry_two', id);
select tests.keep('payment_two', private.finance_bill_pay(tests.id('bill_two'), tests.id('entry_two'),
  current_setting('tests.today')::date, 50000));
select tests.keep('receipt_two', (select id from fin.client_papers where payment_id = tests.id('payment_two')));
select is((select detail ->> 'why' from ops.attention where kind = 'fin.recibo_espera'
           and subject_id = tests.id('receipt_two')::text), 'held',
  'where the firm keeps the receipt for a person, it waits for "Emitir"');
select is((select (detail ->> 'bill')::uuid from ops.attention where kind = 'fin.recibo_espera'
           and subject_id = tests.id('receipt_two')::text), tests.id('bill_two'),
  'and names the bill it was paid on, so the books'' line opens that bill');
select tests.sign_in(tests.id('lawyer_a'));
select is(api.fin_bill(tests.id('bill_two')) -> 'receipt' ->> 'id', tests.id('receipt_two')::text,
  'the bill reads its client''s receipt, so it is issued from the bill');
select is(api.fin_bill(tests.id('bill_two')) -> 'receipt' ->> 'status', 'owed', 'and where the receipt stands');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.fin_bill(tests.id('bill_two')), null, 'another firm reads nothing of the bill nor its receipt');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.fin_paper_issue(%L)', tests.id('receipt_two')), '42501', 'not_allowed',
  'who only reads the books does not issue');
select tests.sign_out();
select tests.sign_in(tests.id('control_a'));
select lives_ok(format('select api.fin_paper_issue(%L)', tests.id('receipt_two')), 'who enters in the books asks it');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'fin.recibo_espera'
           and subject_id = tests.id('receipt_two')::text), 0, 'and nothing waits of it any more');
select tests.sign_in(tests.id('person_a'));
select api.set_autonomy('client_receipt', 'auto');
select tests.sign_out();

-- ---------- An alvará received, its split, a part held and passed on ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.fact_received(%L, null, %L, 0)', tests.id('lawsuit_a'),
  current_setting('tests.today')::date), '22023', 'received_cents', 'an alvará comes with what came');
select tests.keep('fact_a', api.fact_received(tests.id('lawsuit_a'), null, current_setting('tests.today')::date - 2,
  1000000));
select tests.sign_out();
select is((select count(*)::int from ops.jobs where key = tests.id('fact_a')::text
           and kind in ('fin.release_received', 'fin.success_fee')), 2,
  'registering it as received enqueues its release and its success fee');

select tests.keep('release_a', worker.fin_release_received(tests.id('fact_a')));
select is((select path from fin.releases where id = tests.id('release_a')), 'firm',
  'the money falls in the firm''s account where the court pays no client straight');
select is(jsonb_array_length(worker.fin_split_target(tests.id('release_a')) -> 'claimants'), 1,
  'the split reads the lawsuit''s claimants');
select is(worker.fin_split_target(tests.id('release_a')) ->> 'fees_authorized', 'false',
  'and that no fee contract was signed');
select throws_ok(format($$ select worker.fin_split_save(%L, 'repasse-v1', jsonb_build_array(jsonb_build_object(
  'partyId', %L, 'minor', false, 'grossCents', 999999, 'feesCents', 0, 'costsCents', 0, 'held', '[]'::jsonb,
  'payableCents', 999999)), current_date + 7) $$, tests.id('release_a'), tests.id('party_a')), '22023', 'split_mismatch',
  'a split that does not add up to what arrived is never recorded');
select is(worker.fin_split_save(tests.id('release_a'), 'repasse-v1', jsonb_build_array(jsonb_build_object(
  'partyId', tests.id('party_a'), 'minor', false, 'grossCents', 1000000, 'feesCents', 0, 'costsCents', 0,
  'held', '[{"reason": "no_clause", "cents": 300000}]'::jsonb, 'payableCents', 700000)),
  current_setting('tests.today')::date + 5, 300000, 'exito-v1'), 1, 'a split that adds up is recorded');
select tests.keep('share_a', (select id from fin.shares where release_id = tests.id('release_a')));
select results_eq($$ select status, held_cents, payable_cents, person_id from fin.shares where id = tests.id('share_a') $$,
  $$ values ('held', 300000::bigint, 700000::bigint, tests.id('maria')) $$,
  'the fee with no signed clause is held as the part in discussion');
select is((select cents from fin.bills where origin_key = 'success:' || tests.id('fact_a')), 300000::bigint,
  'the alvará''s success fee is written once');
select is((select count(*)::int from ops.attention where kind = 'fin.parte_retida' and subject_id = tests.id('share_a')::text),
  1, 'a part held waits for a sócio');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select throws_ok(format('select api.fin_share_hold(%L, %L)', tests.id('share_a'), 'paid_whole'), '42501', 'not_allowed',
  'only a sócio decides a part held');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select api.fin_share_hold(%L, %L)', tests.id('share_a'), 'paid_whole'), '42501',
  'books_closed', 'another firm reaches nothing');
select is((select count(*)::int from api.fin_shares('todas', null, 1, 25)), 0, 'nor reads a part of it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok(format('select api.fin_share_hold(%L, %L)', tests.id('share_a'), 'paid_whole'),
  'a sócio passes the whole part on');
select tests.sign_out();
select results_eq($$ select status, held_cents, payable_cents from fin.shares where id = tests.id('share_a') $$,
  $$ values ('owed', 0::bigint, 1000000::bigint) $$, 'the part is owed whole to the client');
select is((select count(*)::int from ops.attention where kind = 'fin.repasse' and subject_id = tests.id('share_a')::text
           and due_at is not null), 1, 'and waits to be passed on by its day');
select tests.sign_in(tests.id('control_a'));
select lives_ok(format('select api.fin_share_paid(%L, %L)', tests.id('share_a'), current_setting('tests.today')),
  'who enters in the books records it passed on');
select tests.sign_out();
select results_eq($$ select kind, status, cents from fin.client_papers where share_id = tests.id('share_a') $$,
  $$ values ('prestacao', 'owed', 1000000::bigint) $$, 'the part passed on owes its statement of account');
select is((select count(*)::int from ops.attention where kind = 'fin.repasse'), 0, 'nothing waits of it any more');

-- ---------- The statement read by OneJur: an alvará, the firm's part kept, a part passed on ----------

insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, cents, rule)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'alvara', 500000, 'resultado-v1')
returning tests.keep('fact_b', id);
insert into fin.statements (org_id, account_id, file_name, file_sha256, format)
values (tests.id('firm_a'), tests.id('bank_a'), 'extrato.ofx', repeat('b', 64), 'ofx')
returning tests.keep('statement', id);
insert into fin.statement_lines (org_id, account_id, statement_id, posted_on, cents, memo, line_key)
values (tests.id('firm_a'), tests.id('bank_a'), tests.id('statement'), current_setting('tests.today')::date, 500000,
  'ALVARA 00000018820998090001', 'linha-alvara')
returning tests.keep('line_in', id);
insert into fin.entries (org_id, account_id, kind, cents, category_id, case_id, occurred_on, competence_on, source,
                         by_one, statement_line_id)
values (tests.id('firm_a'), tests.id('bank_a'), 'client_money', 500000,
  private.finance_category(tests.id('firm_a'), 'cliente.recebido'), tests.id('case_a'),
  current_setting('tests.today')::date, date_trunc('month', current_setting('tests.today')::date), 'one', true,
  tests.id('line_in'))
returning tests.keep('entry_in', id);
select tests.keep('release_b', private.finance_release_read(tests.id('fact_b'), tests.id('line_in'), tests.id('entry_in')));
select results_eq($$ select received_by_one, received_entry_id, received_cents from fin.releases
                     where id = tests.id('release_b') $$,
  $$ values (true, tests.id('entry_in'), 500000::bigint) $$, 'a credit read as an expected alvará records it received');
select throws_ok(format('select private.finance_release_read(%L, %L, %L)', tests.id('fact_b'), tests.id('line_in'),
  tests.id('entry_in')), '22023', 'not_expected', 'once: an alvará whose money was read is no longer expected');
select is((select count(*)::int from ops.work_ledger where kind = 'fin.release_read'), 1, 'on OneJur''s ledger');
select is(worker.fin_split_save(tests.id('release_b'), 'repasse-v1', jsonb_build_array(jsonb_build_object(
  'partyId', tests.id('party_a'), 'minor', false, 'grossCents', 500000, 'feesCents', 150000, 'costsCents', 0,
  'held', '[]'::jsonb, 'payableCents', 350000)), current_setting('tests.today')::date + 5, 150000, 'exito-v1'), 1,
  'its split is recorded');
select is((select status from fin.bills where origin_key = 'success:' || tests.id('fact_b')), 'paid',
  'the fees the firm kept settle the alvará''s success fee');
select is((select sum(cents) from fin.entries where case_id = tests.id('case_a') and by_one and cancelled_at is null
           and kind in ('income', 'client_money') and statement_line_id is null), 0::numeric,
  'kept as revenue by entries that move nothing');
select tests.keep('share_b', (select id from fin.shares where release_id = tests.id('release_b')));

insert into fin.statement_lines (org_id, account_id, statement_id, posted_on, cents, memo, line_key)
values (tests.id('firm_a'), tests.id('bank_a'), tests.id('statement'), current_setting('tests.today')::date, -350000,
  'PIX MARIA TESTE', 'linha-repasse')
returning tests.keep('line_out', id);
insert into fin.entries (org_id, account_id, kind, cents, category_id, case_id, occurred_on, competence_on, source,
                         by_one, statement_line_id)
values (tests.id('firm_a'), tests.id('bank_a'), 'client_money', -350000,
  private.finance_category(tests.id('firm_a'), 'cliente.repassado'), tests.id('case_a'),
  current_setting('tests.today')::date, date_trunc('month', current_setting('tests.today')::date), 'one', true,
  tests.id('line_out'))
returning tests.keep('entry_out', id);
select lives_ok(format('select private.finance_share_read(%L, %L, %L)', tests.id('share_b'), tests.id('line_out'),
  tests.id('entry_out')), 'a debit read as a part passed on records it paid by OneJur');
select results_eq($$ select status, paid_by_one, paid_entry_id from fin.shares where id = tests.id('share_b') $$,
  $$ values ('paid', true, tests.id('entry_out')) $$, 'on the line''s day, with its entry');
select tests.sign_out();
select tests.sign_in(tests.id('control_a'));
select lives_ok(format('select api.fin_entry_cancel(%L, %L)', tests.id('entry_out'), 'Não era o repasse'),
  'the entry of the line is cancelled');
select tests.sign_out();
select results_eq($$ select status, paid_entry_id is null from fin.shares where id = tests.id('share_b') $$,
  $$ values ('owed', true) $$, 'and the part goes back to owed');
select is((select status from fin.client_papers where share_id = tests.id('share_b') order by round desc limit 1), 'void',
  'with its statement of account voided');

-- ---------- The client's link ----------

select is(jsonb_array_length(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) -> 'money' -> 'shares'),
  2, 'the client sees their parts on their link');
select throws_ok(format($$ select api.link_money_account(%L, 'pix', '{"pix_key": "529.982.247-25"}'::jsonb) $$,
  current_setting('tests.link')::jsonb ->> 'token'), '22023', 'not_own_cpf',
  'the account they receive in is always in their own CPF');
select lives_ok(format($$ select api.link_money_account(%L, 'pix', '{"pix_key": "123.456.789-09"}'::jsonb) $$,
  current_setting('tests.link')::jsonb ->> 'token'), 'a Pix key that is their CPF');
select set_config('app.actor', '', true);
select is(api.link_view(current_setting('tests.link')::jsonb ->> 'token', false) -> 'money' -> 'account' ->> 'ends', '8909',
  'shown by its last digits');
select set_config('app.actor', '', true);
select is(private.finance_person_money_waits(tests.id('maria')), true,
  'a part still owed keeps the person''s data from being erased');

-- ---------- A case's costs and the money tab ----------

select tests.keep('costs_only', tests.person('custos.a'));
select tests.member(tests.id('firm_a'), tests.id('costs_only'), 'atendimento');
select tests.sign_in(tests.id('costs_only'));
select tests.keep('cost_a', api.fin_case_cost_save(tests.id('case_a'), jsonb_build_object('description', 'Custas iniciais',
  'cents', '15000', 'spent_on', current_setting('tests.today'), 'paid_by', 'firm', 'owed_by', 'client')));
select is(jsonb_array_length(api.case_tab_dinheiro(tests.id('case_a')) -> 'costs'), 1,
  'anybody of the firm reads the case''s costs');
select is(api.case_tab_dinheiro(tests.id('case_a')) -> 'fees', 'null'::jsonb, 'and who only reads costs no fees');
select tests.sign_out();
select is((select source || ':' || status from fin.bills where origin_key = 'cost:' || tests.id('cost_a')), 'cost:open',
  'a cost the client owes back is a bill of its reimbursement');
select tests.sign_in(tests.id('control_a'));
select lives_ok(format('select api.fin_case_cost_absorb(%L, %L)', tests.id('cost_a'), 'O escritório assume'),
  'who enters absorbs the cost');
select is((api.case_tab_dinheiro(tests.id('case_a')) -> 'fees' ->> 'source'), 'terms', 'who reads the books sees the fees');
select tests.sign_out();
select is((select status from fin.bills where origin_key = 'cost:' || tests.id('cost_a')), 'cancelled',
  'its reimbursement is cancelled, never deleted');

-- ---------- The path of the money ----------

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.fin_money_path_set('direct') $$, 'who configures says the firm''s path');
select tests.sign_out();
select is((private.finance_money_path(tests.id('case_a'))).path, 'firm',
  'the court paying the client straight only where it accepts it');

select * from finish();
