-- The statement and its conciliation (docs/PLANO.md F10; FI-014 to FI-022, FI-025, FI-060, FI-062), with two firms:
-- only who enters in the books imports, with the second factor; the same file twice adds nothing; a line the account
-- has is known, one with another identity and the same day, value and memo is a possible repetition, kept; a line out
-- of the books' days stays out; the finish enqueues OneJur's decision; the worker applies the rule's decisions checked
-- again (a bill paid by OneJur, an entry by hand joined, a client's money, a transfer's two legs, a firm's rule), leaves
-- what no longer fits and an alvará the client's money cannot read yet to a person, and sends the rest to the AI; the
-- AI's sure answer enters where the firm lets it and is a suggestion where it does not; a person decides and keeps a
-- rule, or undoes what was decided (the entry cancelled, the bill reopened, OneJur's act undone, never decided again);
-- a statement removed undoes what it brought; a PDF enters only as read and is set aside when it does not add up; what
-- waits is opened by account; and firm B reads and changes nothing of firm A's.
select plan(96);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));

-- A helper of the test: a page of lines with their keys, as the rule writes them in TypeScript.
create or replace function tests.fin_line(p_day date, p_cents bigint, p_memo text, p_words text, p_id text default null,
  p_n int default 1) returns jsonb
language sql as $$
  select jsonb_build_object('posted_on', p_day, 'cents', p_cents, 'memo', p_memo, 'bank_id', p_id,
    'base', p_day::text || '|' || p_cents::text || '|' || p_words,
    'key', p_day::text || '|' || p_cents::text || '|' || p_words || '|' || coalesce('id:' || p_id, '#' || p_n))
$$;
grant execute on function tests.fin_line(date, bigint, text, text, text, int) to public;

-- ---------- The books of firm A ----------
select tests.sign_in(tests.id('person_a'));
select is(api.fin_open_books(current_setting('tests.today')::date - 40), '{"ok": true, "first": true}'::jsonb,
  'who decides opens the books');
select tests.keep('bank_a', api.fin_account_save(null, '{"kind": "bank", "name": "Conta principal", "opening_cents": "100000"}'::jsonb));
select tests.keep('saving_a', api.fin_account_save(null, '{"kind": "bank", "name": "Conta reserva"}'::jsonb));
select tests.keep('cash_a', api.fin_account_save(null, '{"kind": "cash", "name": "Caixa"}'::jsonb));
select tests.keep('cat_rent', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.aluguel'));
select tests.keep('cat_fees', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.financeiras'));
select tests.keep('cat_income', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'receita.contratuais'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
-- An entry by hand the statement will show, and a bill to pay it will settle.
select tests.keep('hand_a', (api.fin_entry_save(jsonb_build_object('kind', 'expense', 'account_id', tests.id('bank_a'),
  'cents', '30000', 'occurred_on', current_setting('tests.today')::date - 6, 'category_id', tests.id('cat_rent'))) ->> 'id')::uuid);
select tests.sign_out();
insert into fin.bills (org_id, direction, counterparty, category_id, cents, due_on, competence_on)
values (tests.id('firm_a'), 'pay', 'Energia Teste', (select id from fin.categories where org_id = tests.id('firm_a')
        and code = 'despesa.utilidades'), 18990, current_setting('tests.today')::date - 5,
        date_trunc('month', current_setting('tests.today')::date)::date)
returning tests.keep('bill_a', id);
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status, filed_on)
values (tests.id('firm_a'), tests.id('case_a'), '00012342320998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed',
        current_setting('tests.today')::date - 300)
returning tests.keep('lawsuit_a', id);
insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, cents, rule, created_at)
values (tests.id('firm_a'), tests.id('lawsuit_a'), tests.id('case_a'), 'alvara', 250000, 'resultado-v1', now() - interval '30 days')
returning tests.keep('fact_a', id);

-- ---------- Who imports ----------
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.fin_statement_begin(%L, %L)', tests.id('bank_a'),
  '{"file_name": "a.ofx", "sha256": "' || repeat('a', 64) || '", "format": "ofx"}'), '42501', 'not_allowed',
  'who reads only the cases'' costs imports no statement');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok(format('select api.fin_statement_begin(%L, %L)', tests.id('bank_a'),
  '{"file_name": "a.ofx", "sha256": "' || repeat('a', 64) || '", "format": "ofx"}'), '42501', 'factor_due',
  'never without the second factor');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.fin_statement_begin(%L, %L)', tests.id('bank_a'),
  '{"file_name": "a.ofx", "sha256": "xyz", "format": "ofx"}'), '22023', 'file', 'a file is named by its SHA-256');
select throws_ok(format('select api.fin_statement_begin(%L, %L)', tests.id('bank_a'),
  '{"file_name": "a.doc", "sha256": "' || repeat('a', 64) || '", "format": "doc"}'), '22023', 'format',
  'only the formats the books read');
select tests.keep('st_a', (api.fin_statement_begin(tests.id('bank_a'), jsonb_build_object('file_name', 'outubro.ofx',
  'sha256', repeat('a', 64), 'format', 'ofx', 'balance_cents', '0', 'balance_on', current_setting('tests.today'))) ->> 'id')::uuid);
select is((api.fin_statement_begin(tests.id('bank_a'), jsonb_build_object('file_name', 'outubro.ofx',
  'sha256', repeat('a', 64), 'format', 'ofx')) ->> 'id')::uuid, tests.id('st_a'),
  'an import interrupted is taken up again by the same file');

select is(api.fin_statement_lines_add(tests.id('st_a'), jsonb_build_array(
    tests.fin_line(current_setting('tests.today')::date - 4, -18990, 'PAG BOLETO ENERGIA', 'pag boleto energia', 'F1'),
    tests.fin_line(current_setting('tests.today')::date - 5, -30000, 'PIX ENVIADO ALUGUEL', 'pix enviado aluguel', 'F2'),
    tests.fin_line(current_setting('tests.today')::date - 3, 250000, 'TED ALVARA JUDICIAL', 'ted alvara judicial', 'F3'),
    tests.fin_line(current_setting('tests.today')::date - 3, 90000, 'LEVANTAMENTO JUDICIAL', 'levantamento judicial', 'F4'),
    tests.fin_line(current_setting('tests.today')::date - 2, -50000, 'TED MESMA TITULARIDADE', 'ted mesma titularidade', 'F5'),
    tests.fin_line(current_setting('tests.today')::date - 2, -3590, 'TARIFA PACOTE SERVICOS', 'tarifa pacote servicos', 'F6'),
    tests.fin_line(current_setting('tests.today')::date - 2, -3590, 'TARIFA PACOTE SERVICOS', 'tarifa pacote servicos', 'F7'),
    tests.fin_line(current_setting('tests.today')::date - 1, -12000, 'COMPRA PAPELARIA', 'compra papelaria', 'F8'),
    tests.fin_line(current_setting('tests.today')::date - 1, 45000, 'PIX RECEBIDO', 'pix recebido', 'F9'),
    tests.fin_line(current_setting('tests.today')::date - 100, -500, 'ANTIGA', 'antiga', 'F0'))),
  '{"added": 9, "known": 0, "outside": 1, "repeated": 1}'::jsonb,
  'the lines come in, a possible repetition kept and said, a line before the first day left out');
select is(api.fin_statement_lines_add(tests.id('st_a'), jsonb_build_array(
    tests.fin_line(current_setting('tests.today')::date - 4, -18990, 'PAG BOLETO ENERGIA', 'pag boleto energia', 'F1'))),
  '{"added": 0, "known": 1, "outside": 0, "repeated": 0}'::jsonb, 'a line the account has is known and added once');
select throws_ok(format('select api.fin_statement_lines_add(%L, %L)', tests.id('st_a'),
  '[{"posted_on": "2099-01-01", "cents": 10, "memo": "X", "base": "outra|10|x", "key": "outra|10|x|#1"}]'),
  '22023', 'lines', 'a key out of its shape is refused');
select is((select repeat_of is not null from fin.statement_lines where statement_id = tests.id('st_a') and bank_id = 'F7'),
  true, 'the second tariff of one day, value and memo is a possible repetition of the first');

-- The other leg of the transfer arrives in the other account's statement.
select tests.keep('st_b', (api.fin_statement_begin(tests.id('saving_a'), jsonb_build_object('file_name', 'reserva.csv',
  'sha256', repeat('b', 64), 'format', 'csv')) ->> 'id')::uuid);
select lives_ok(format('select api.fin_statement_lines_add(%L, %L)', tests.id('st_b'), jsonb_build_array(
    tests.fin_line(current_setting('tests.today')::date - 2, 50000, 'TED RECEBIDA', 'ted recebida', null, 1))),
  'a spreadsheet''s line with no id of the bank''s comes with its count in the file');
select is((api.fin_statement_finish(tests.id('st_b')) ->> 'new')::int, 1, 'the other statement is finished');

-- A rule of the firm, kept before.
select tests.sign_out();
insert into fin.rules (org_id, words, direction, kind, category_id)
values (tests.id('firm_a'), 'tarifa', 'out', 'expense', tests.id('cat_fees')),
       (tests.id('firm_a'), 'tarifa pacote', 'out', 'expense', tests.id('cat_fees'));
select tests.sign_in(tests.id('person_a'));

select is(api.fin_statement_finish(tests.id('st_a')) ->> 'new', '9', 'the statement is finished with its counts');
select is((select status from fin.statements where id = tests.id('st_a')), 'done', 'and is done');
select is((api.fin_statement_begin(tests.id('bank_a'), jsonb_build_object('file_name', 'outubro.ofx',
  'sha256', repeat('a', 64), 'format', 'ofx')) ->> 'already')::boolean, true, 'the same file twice adds nothing');
select is((select lines_waiting from fin.account_state where account_id = tests.id('bank_a')), 9,
  'the account says its lines wait');
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'fin.decide_lines' and key = tests.id('st_a')::text), 1,
  'OneJur''s decision of its lines is enqueued in the same transaction');
select is((select count(*)::int from ops.audit_events where action = 'fin.statement_imported'
           and entity_id = tests.id('st_a')::text), 1, 'the import is on the record');

-- ---------- The rule's decisions, applied by the worker ----------
select tests.as_worker();
select is(jsonb_array_length(worker.decide_lines_target(tests.id('st_a')) -> 'lines'), 9,
  'the rule reads the statement''s lines that wait');
select is(jsonb_array_length(worker.decide_lines_target(tests.id('st_a')) -> 'bills'), 1, 'with the open bills');
select is(jsonb_array_length(worker.decide_lines_target(tests.id('st_a')) -> 'releases'), 1, 'the alvarás expected');
select is(jsonb_array_length(worker.decide_lines_target(tests.id('st_a')) -> 'others'), 1,
  'and the other accounts'' lines that wait');
select tests.sign_out();
select tests.keep('l_bill', (select id from fin.statement_lines where bank_id = 'F1'));
select tests.keep('l_hand', (select id from fin.statement_lines where bank_id = 'F2'));
select tests.keep('l_release', (select id from fin.statement_lines where bank_id = 'F3'));
select tests.keep('l_client', (select id from fin.statement_lines where bank_id = 'F4'));
select tests.keep('l_transfer', (select id from fin.statement_lines where bank_id = 'F5'));
select tests.keep('l_rule', (select id from fin.statement_lines where bank_id = 'F6'));
select tests.keep('l_repeat', (select id from fin.statement_lines where bank_id = 'F7'));
select tests.keep('l_shop', (select id from fin.statement_lines where bank_id = 'F8'));
select tests.keep('l_pix', (select id from fin.statement_lines where bank_id = 'F9'));
select tests.keep('l_other', (select id from fin.statement_lines where statement_id = tests.id('st_b')));
select tests.keep('rule_long', (select id from fin.rules where org_id = tests.id('firm_a') and words = 'tarifa pacote'));
select tests.as_worker();

select is(worker.lines_decided(tests.id('st_a'), jsonb_build_array(
    jsonb_build_object('line', tests.id('l_bill'), 'step', 'bill', 'bill', tests.id('bill_a'), 'base', 18990, 'extra', 0,
                       'discount', 0),
    jsonb_build_object('line', tests.id('l_hand'), 'step', 'entry', 'entry', tests.id('hand_a')),
    jsonb_build_object('line', tests.id('l_release'), 'step', 'release', 'fact', tests.id('fact_a')),
    jsonb_build_object('line', tests.id('l_client'), 'step', 'client_money'),
    jsonb_build_object('line', tests.id('l_transfer'), 'step', 'transfer', 'other', tests.id('l_other')),
    jsonb_build_object('line', tests.id('l_rule'), 'step', 'rule', 'rule', tests.id('rule_long')),
    jsonb_build_object('line', tests.id('l_repeat'), 'step', 'rule', 'rule', tests.id('rule_long')),
    jsonb_build_object('line', tests.id('l_shop'), 'step', 'bill', 'bill', tests.id('bill_a'), 'base', 12000))),
  '{"left": 1, "state": "decided", "decided": 6}'::jsonb,
  'the rule''s decisions are applied, what no longer fits left to a person, a repetition never');
select tests.sign_out();
select is((select status from fin.bills where id = tests.id('bill_a')), 'paid', 'the bill is settled by the line');
select is((select by_one from fin.bill_payments where bill_id = tests.id('bill_a')), true, 'as OneJur''s payment');
select is((select decided_rule from fin.statement_lines where id = tests.id('l_bill')), 'conciliacao-v1:bill',
  'the line keeps the rule and its step');
select is((select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and kind = 'fin.bill_settled'
           and undone_at is null), 1, 'settling a bill is on the ledger of what OneJur did');
select is((select state || ':' || (entry_id = tests.id('hand_a'))::text from fin.statement_lines where id = tests.id('l_hand')),
  'matched:true', 'an entry by hand is joined, never counted twice');
select is((select count(*)::int from fin.entries where statement_line_id = tests.id('l_hand')), 1,
  'and no second entry is written');
select is((select received_by_one::text || ':' || received_cents from fin.releases where fact_id = tests.id('fact_a')),
  'true:250000', 'the money of an expected alvará is that alvará received, by OneJur');
select is((select kind || ':' || coalesce(case_id::text, '') from fin.entries where statement_line_id = tests.id('l_release')),
  'client_money:' || tests.id('case_a'), 'as a client''s money of its case, never revenue');
select is((select kind from fin.entries where statement_line_id = tests.id('l_client')), 'client_money',
  'a client''s money by the words is never revenue');
select is((select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'fin.dinheiro_a_separar'), 1,
  'and waits to be set apart');
select is((select count(distinct transfer_id)::int || ':' || count(*)::int from fin.entries
           where statement_line_id in (tests.id('l_transfer'), tests.id('l_other'))), '1:2',
  'a transfer is two legs of one transfer');
select is((select state from fin.statement_lines where id = tests.id('l_other')), 'entered',
  'the other account''s line is decided with it');
select is((select category_id from fin.entries where statement_line_id = tests.id('l_rule')), tests.id('cat_fees'),
  'a rule of the firm enters its line');
select is((select state from fin.statement_lines where id = tests.id('l_repeat')), 'pending',
  'a possible repetition is never decided by the rule');
select is((select decided_at is not null from fin.statements where id = tests.id('st_a')), true,
  'the statement is marked decided');
select is((select count(*)::int from ops.jobs where kind = 'fin.categorize_lines' and key = tests.id('st_a')::text), 1,
  'what no rule decided goes to the AI');
select is((select balance_cents from fin.account_state where account_id = tests.id('saving_a')), 50000::bigint,
  'the accounts are written again');

-- ---------- The AI's reading ----------
select tests.keep('cat_material', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.material'));
select tests.as_worker();
select is(jsonb_array_length(worker.categorize_target(tests.id('st_a')) -> 'lines'), 2,
  'the AI reads the lines left, never a repetition');
select is((select count(*)::int from jsonb_array_elements(worker.categorize_target(tests.id('st_a')) -> 'categories') c
           where c ->> 'kind' = 'transfer'), 0, 'with the firm''s chart but the transfer''s line');
select is(worker.lines_categorized(tests.id('st_a'), null, jsonb_build_array(
    jsonb_build_object('line', tests.id('l_shop'), 'category',
      tests.id('cat_material'), 'who', 'Papelaria Teste',
      'sure', true),
    jsonb_build_object('line', tests.id('l_pix'), 'category', tests.id('cat_income'), 'who', '', 'sure', false),
    jsonb_build_object('line', tests.id('l_release'), 'category', tests.id('cat_income'), 'who', '', 'sure', true)),
    array[tests.id('l_shop')]) ->> 'entered', '1',
  'a sure answer of the money''s way enters, as asked; a line not handed is never answered');
select tests.sign_out();
select is((select decided_rule || ':' || decided_by_one::text from fin.statement_lines where id = tests.id('l_shop')),
  'categorizacao-v1:true', 'the AI''s entry is OneJur''s');
select is((select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and kind = 'fin.line_entered'), 1,
  'and on the ledger');
select is((select ai_asked from fin.statement_lines where id = tests.id('l_pix')), false,
  'an answer of a line not handed is not taken');
select is((select count(*)::int from ops.jobs where kind = 'fin.categorize_lines' and key = tests.id('st_a')::text), 1,
  'the line never asked is asked in another run');
select is((select (detail ->> 'count')::int from ops.attention where org_id = tests.id('firm_a')
           and kind = 'fin.linhas_esperando' and subject_id = tests.id('bank_a')::text), 1,
  'the lines left to a person wait by account');
insert into ai.firm_autonomy (org_id, decision, mode) values (tests.id('firm_a'), 'finance_lines', 'approval');
select tests.as_worker();
select is(worker.lines_categorized(tests.id('st_a'), null, jsonb_build_array(
    jsonb_build_object('line', tests.id('l_pix'), 'category', tests.id('cat_income'), 'who', '', 'sure', true)),
    array[tests.id('l_pix')]) ->> 'suggested', '1',
  'where the firm keeps the lines for a person, a sure answer is only a suggestion');
select tests.sign_out();
select is((select ai_asked::text || ':' || ai_sure::text || ':' || state from fin.statement_lines where id = tests.id('l_pix')),
  'true:true:pending', 'kept on the line, asked once');
delete from ai.firm_autonomy where org_id = tests.id('firm_a');
select tests.as_worker();
select is(worker.categorize_target(tests.id('st_a')), null, 'nothing is left to ask');
select tests.sign_out();

-- ---------- What a person reads and decides ----------
select tests.sign_in(tests.id('person_a'));
select is((select esperam || ':' || by_one || ':' || todas from api.fin_line_counts(null)), '2:8:10',
  'the views count what waits for a person, what OneJur decided, and all');
select is((select count(*)::int from api.fin_lines('esperam', tests.id('bank_a'), 1, 50)), 2,
  'the view of what waits lists those lines');
select is((select suggested_category_name from api.fin_lines('esperam', null, 1, 50) where id = tests.id('l_pix')),
  'Honorários contratuais', 'with OneJur''s suggestion');
select is(api.fin_line_candidates(tests.id('l_repeat')) -> 'line' -> 'repeat_of' ->> 'state', 'entered',
  'the panel says which line a repetition may repeat');
select is((select count(*)::int from api.fin_statements() where id = tests.id('st_a') and lines_waiting = 2), 1,
  'the statement says how many wait');
select throws_ok(format('select api.fin_line_decide(%L, %L)', tests.id('l_bill'), '{"as": "nothing"}'), '22023',
  'line_decided', 'a line decided is undone before it is decided again');
select lives_ok(format('select api.fin_line_decide(%L, %L)', tests.id('l_repeat'), '{"as": "nothing"}'),
  'a person says a repetition is nothing');
select throws_ok(format('select api.fin_line_decide(%L, %L)', tests.id('l_pix'),
  '{"as": "entry", "kind": "income", "rule_words": "Não, isto não"}'), '22023', 'rule_words',
  'a rule''s words come as the rule compares them');
select lives_ok(format('select api.fin_line_decide(%L, %L)', tests.id('l_pix'),
  jsonb_build_object('as', 'entry', 'kind', 'income', 'category_id', tests.id('cat_income'), 'rule_words', 'pix recebido')),
  'a person enters a line and keeps a rule');
select is((select kind || ':' || direction from fin.rules where org_id = tests.id('firm_a') and words = 'pix recebido'),
  'income:in', 'the rule is the firm''s for the money''s way');
select is((select source from fin.entries where statement_line_id = tests.id('l_pix')), 'manual',
  'the person''s entry is theirs');
select tests.sign_out();
select ok((select count(*) from ops.jobs where kind = 'fin.decide_lines') >= 1,
  'OneJur goes over the lines that wait with the new rule');
select tests.sign_in(tests.id('person_a'));

-- ---------- Undoing ----------
select is((select count(*)::int from api.fin_entries('automaticos', null, 1, 50) where line_id = tests.id('l_bill')), 1,
  'an entry OneJur wrote from a line names that line, so it is undone from the entry');
select is((select count(*)::int from jsonb_array_elements(api.fin_bill(tests.id('bill_a')) -> 'payments') p
           where p ->> 'line' = tests.id('l_bill')::text), 1,
  'and the bill''s payment read in the statement names its line too');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.fin_entries('todos', null, 1, 50) where line_id = tests.id('l_bill')), 0,
  'another firm reads none of those entries');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.fin_line_undo(tests.id('l_bill')), '{"changed": true}'::jsonb, 'who enters undoes what OneJur decided');
select is((select cancelled_reason is not null from fin.entries where statement_line_id = tests.id('l_bill')), true,
  'its entry is cancelled with the reason');
select is((select status from fin.bills where id = tests.id('bill_a')), 'open', 'the bill it paid reopens');
select tests.sign_out();
select is((select count(*)::int from ops.work_ledger where kind = 'fin.bill_settled' and undone_at is not null), 1,
  'OneJur''s act is marked undone');
select tests.sign_in(tests.id('person_a'));
select is((select state || ':' || (undone_at is not null)::text from fin.statement_lines where id = tests.id('l_bill')),
  'pending:true', 'and the line waits for a person');
select lives_ok(format('select api.fin_line_undo(%L)', tests.id('l_transfer')), 'a transfer is undone');
select is((select state from fin.statement_lines where id = tests.id('l_other')), 'pending',
  'with its other leg''s line');
select tests.sign_out();
select tests.as_worker();
select is((select count(*)::int from jsonb_array_elements(worker.decide_lines_target(tests.id('st_a')) -> 'lines') x
           where (x ->> 'id')::uuid = tests.id('l_bill')), 0, 'a line a person undid is never decided again by the rule');

-- ---------- Firm B ----------
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.fin_open_books(current_setting('tests.today')::date - 10) ->> 'ok', 'true', 'firm B opens its books');
select is((select count(*)::int from api.fin_lines('todas', null, 1, 50)), 0, 'and reads none of firm A''s lines');
select is((select count(*)::int from api.fin_statements()), 0, 'nor its statements');
select is(api.fin_line_candidates(tests.id('l_pix')), null, 'nor a line''s panel');
select throws_ok(format('select api.fin_line_undo(%L)', tests.id('l_pix')), 'P0002', 'not_found',
  'nor undoes one');
select throws_ok(format('select api.fin_statement_begin(%L, %L)', tests.id('bank_a'),
  '{"file_name": "a.ofx", "sha256": "' || repeat('c', 64) || '", "format": "ofx"}'), '22023', 'account',
  'nor imports into an account of firm A');
select throws_ok(format('select api.fin_statement_remove(%L, %L)', tests.id('st_a'), 'Engano'), 'P0002', 'not_found',
  'nor removes its statement');
select tests.sign_out();

-- ---------- Removing a statement ----------
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.fin_statement_remove(%L, %L)', tests.id('st_a'), 'x'), '22023', 'reason',
  'a statement leaves with a reason');
select is((api.fin_statement_remove(tests.id('st_a'), 'Importado na conta errada') ->> 'lines')::int, 9,
  'it leaves whole, with its lines');
select is((select count(*)::int from fin.entries e where e.org_id = tests.id('firm_a') and e.cancelled_at is null), 1,
  'what it brought is undone, by OneJur or by a person');
select is((select cancelled_at is null and statement_line_id is null from fin.entries where id = tests.id('hand_a')), true,
  'an entry written by hand it joined is let go and stays');
select is((api.fin_statement_begin(tests.id('bank_a'), jsonb_build_object('file_name', 'outubro.ofx',
  'sha256', repeat('a', 64), 'format', 'ofx')) ->> 'already')::boolean, false, 'and the same file can come again');

-- ---------- A statement in PDF ----------
select tests.sign_out();
select tests.keep('pdf_file', gen_random_uuid());
insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
values (tests.id('pdf_file'), tests.id('firm_a'), 'firm-files',
        'org/' || tests.id('firm_a') || '/books_statement/' || tests.id('pdf_file'), 'books_statement', 'extrato.pdf',
        'application/pdf', 1000, repeat('d', 64), 'stored', now(), now());
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.fin_statement_begin(%L, %L)', tests.id('saving_a'),
  '{"file_name": "extrato.pdf", "sha256": "' || repeat('d', 64) || '", "format": "pdf"}'), '22023', 'file',
  'a PDF comes as a document of the books');
select tests.keep('st_pdf', (api.fin_statement_begin(tests.id('saving_a'), jsonb_build_object('file_name', 'extrato.pdf',
  'sha256', repeat('d', 64), 'format', 'pdf', 'file_id', tests.id('pdf_file'))) ->> 'id')::uuid);
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'fin.read_statement_pdf' and key = tests.id('st_pdf')::text), 1,
  'OneJur''s reading of the PDF is enqueued');
select tests.as_worker();
select is(worker.statement_pdf_target(tests.id('st_pdf')) ->> 'file_state', 'stored', 'the worker reads its file');
select is(worker.statement_pdf_read(tests.id('st_pdf'), null, 'unbalanced', -1, '{"note": "Uma página cortada"}'::jsonb),
  'refused', 'a PDF that does not add up brings nothing');
select tests.sign_out();
select is((select status || ':' || pdf_problem || ':' || pdf_gap_cents from fin.statements where id = tests.id('st_pdf')),
  'removed:unbalanced:-1', 'and is set aside, with why');
select tests.sign_in(tests.id('person_a'));
select tests.keep('st_pdf2', (api.fin_statement_begin(tests.id('saving_a'), jsonb_build_object('file_name', 'extrato.pdf',
  'sha256', repeat('d', 64), 'format', 'pdf', 'file_id', tests.id('pdf_file'))) ->> 'id')::uuid);
select tests.sign_out();
select tests.as_worker();
select is(worker.statement_pdf_read(tests.id('st_pdf2'), null, null, null, jsonb_build_object(
    'starts_on', current_setting('tests.today')::date - 9, 'ends_on', current_setting('tests.today'),
    'balance_cents', 47000, 'balance_on', current_setting('tests.today'),
    'lines', jsonb_build_array(tests.fin_line(current_setting('tests.today')::date - 8, -3000, 'TARIFA', 'tarifa')))),
  'read', 'a PDF that adds up comes in as an OFX''s lines do');
select tests.sign_out();
select is((select status || ':' || lines_new from fin.statements where id = tests.id('st_pdf2')), 'done:1',
  'and the statement is done');
select is((select count(*)::int from ops.jobs where kind = 'fin.decide_lines' and key = tests.id('st_pdf2')::text), 1,
  'with OneJur''s decision enqueued');

-- ---------- The nets ----------
select tests.sign_out();
delete from ops.jobs where kind in ('fin.decide_lines', 'fin.categorize_lines') and key = tests.id('st_pdf2')::text;
select is(worker.reconcile_decide_lines() >= 1, true, 'the hourly net asks again a statement never decided');
select is((select count(*)::int from private.attention_fin_statement_late() x where x.subject_id = tests.id('cash_a')::text),
  0, 'the cash never waits for a statement');

select * from finish();
