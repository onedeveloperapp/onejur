-- The books' reports and the closing of a month (docs/PLANO.md F10; FI-012, FI-013, FI-067 to FI-075), with two
-- firms: the report of a month by competence (a client's money, the transfers and the partners' capital out of the
-- income statement, the profits distributed below the result, the taxes said when entered) and by the cash (the
-- client's money in its own block), only to who reads the books; the budget by who configures; a month closed by who
-- configures only when its list is green, refusing a person's entry and cancellation by the command and by the
-- trigger on every other path, OneJur's entries from a statement still coming in and counted; reopened with a reason;
-- OneJur closing on the 25th with the rule's version, never a month a person reopened; the file of the entries within
-- the day's limit, on the record with the format and how many; the accountant and the package sent only to them,
-- never read by the platform's e-mail net; and the six years after which a movement forgets who it was of.
select plan(66);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select set_config('tests.month', (date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date::text, true);
select set_config('tests.day', (current_setting('tests.month')::date + 9)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('control_a', tests.person('controladoria.a'));
select tests.member(tests.id('firm_a'), tests.id('control_a'), 'controladoria');
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');

-- ---------- The books of firm A ----------

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 70);
select api.fin_access_set(tests.id('control_a'), 'operate');
select tests.keep('cash_a', api.fin_account_save(null, '{"kind": "cash", "name": "Caixa", "opening_cents": "10000"}'::jsonb));
select tests.keep('center_a', (select id from fin.cost_centers where org_id = tests.id('firm_a') and name = 'Consumidor'));
select tests.keep('c_fees', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'receita.contratuais'));
select tests.keep('c_rent', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.aluguel'));
select tests.keep('c_tax', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.tributos'));
select tests.keep('c_labore', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'socio.prolabore'));
select tests.keep('c_profit', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'socio.lucros'));
select tests.keep('c_client', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'cliente.recebido'));
select tests.keep('c_bank', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.financeiras'));
select tests.keep('c_other', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'receita.outras'));
select api.fin_entry_save(jsonb_build_object('kind', 'income', 'account_id', tests.id('cash_a'), 'cents', '100000',
  'category_id', tests.id('c_fees'), 'cost_center_id', tests.id('center_a'),
  'occurred_on', current_setting('tests.day'), 'counterparty', 'Cliente Teste'));
select api.fin_entry_save(jsonb_build_object('kind', 'expense', 'account_id', tests.id('cash_a'), 'cents', '30000',
  'category_id', tests.id('c_rent'), 'occurred_on', current_setting('tests.day')));
select api.fin_entry_save(jsonb_build_object('kind', 'expense', 'account_id', tests.id('cash_a'), 'cents', '5000',
  'category_id', tests.id('c_tax'), 'occurred_on', current_setting('tests.day')));
select api.fin_entry_save(jsonb_build_object('kind', 'partner', 'way', 'out', 'account_id', tests.id('cash_a'),
  'cents', '20000', 'category_id', tests.id('c_labore'), 'occurred_on', current_setting('tests.day'),
  'counterparty', 'Sócia Teste'));
select api.fin_entry_save(jsonb_build_object('kind', 'partner', 'way', 'out', 'account_id', tests.id('cash_a'),
  'cents', '10000', 'category_id', tests.id('c_profit'), 'occurred_on', current_setting('tests.day'),
  'counterparty', 'Sócia Teste'));
select tests.keep('client_entry', (api.fin_entry_save(jsonb_build_object('kind', 'client_money', 'way', 'in',
  'account_id', tests.id('cash_a'), 'cents', '50000', 'category_id', tests.id('c_client'),
  'occurred_on', current_setting('tests.day'))) ->> 'id')::uuid);

-- ---------- The report ----------

select is((select sum((x ->> 'cents')::bigint) from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dre') x
           where x ->> 'line' = 'receita'), 100000::numeric, 'the revenue is the fees of the month');
select is((select sum((x ->> 'cents')::bigint) from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dre') x
           where x ->> 'line' = 'despesa'), -50000::numeric, 'the expenses carry the pro-labore');
select is((select sum((x ->> 'cents')::bigint) from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dre') x
           where x ->> 'line' = 'deducao'), -5000::numeric, 'the taxes entered are a deduction');
select is((select count(*)::int from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dre') x
           where x ->> 'category' in ('Dinheiro de cliente recebido', 'Distribuição de lucros')), 0,
  'a client''s money and the profits never reach the income statement');
select is((api.fin_report(current_setting('tests.month')::date) -> 'current' ->> 'distribution')::bigint, 10000::bigint, 'the profits go below the result');
select is((api.fin_report(current_setting('tests.month')::date) -> 'current' ->> 'taxes')::boolean, true, 'and it says a tax was entered');
select is((select (x ->> 'cents')::bigint from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dfc') x
           where x ->> 'line' = 'clientes'), 50000::bigint, 'the cash flow keeps the client''s money in its own block');
select is((select (x ->> 'cents')::bigint from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dfc') x
           where x ->> 'line' = 'operacional'), 45000::bigint, 'and the operations apart');
select is((select (x ->> 'income')::bigint from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'centers') x
           where x ->> 'center' = 'Consumidor'), 100000::bigint, 'the revenue by cost center');
select is((select count(*)::int from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'partners') x
           where x ->> 'partner' = 'Sócia Teste'), 2, 'the partners'' categories by who was written');
select is(api.fin_report(current_setting('tests.month')::date) -> 'check', '{"lines": 0, "accounts": 0, "apart": 1}'::jsonb,
  'the month''s list counts the client''s money to set apart');
select ok(api.fin_report(current_setting('tests.month')::date) ? 'last_year' and api.fin_report(current_setting('tests.month')::date) ? 'previous', 'with the month before and a year before');
select isnt(api.fin_forecast(), null::jsonb, 'who decides reads the 13 weeks');
select is(jsonb_array_length(api.fin_forecast() -> 'weeks'), 13, 'thirteen of them');
select is((api.fin_forecast() ->> 'balance')::bigint, (10000 + 100000 - 30000 - 5000 - 20000 - 10000)::bigint,
  'from the balance of the firm''s own money, never the client''s');

-- ---------- The budget ----------

select throws_ok(format($$ select api.fin_budget_save(%L, '[{"category_id": "%s", "cents": "0"}]'::jsonb, 1) $$,
  current_setting('tests.month'), tests.id('c_rent')), '22023', 'rows', 'a budget is more than zero');
select is(api.fin_budget_save(current_setting('tests.month')::date,
  jsonb_build_array(jsonb_build_object('category_id', tests.id('c_rent'), 'cents', '25000')), 3), 1,
  'who configures says what the rent should come to, for three months');
select is((select count(*)::int from fin.budgets where org_id = tests.id('firm_a')), 3, 'one row a month');
select is(api.fin_report(current_setting('tests.month')::date) -> 'budget' -> 'rows' -> 0 ->> 'actual', '30000', 'and the report sets it against what came');
select is((api.fin_report(current_setting('tests.month')::date) -> 'budget' ->> 'outside_expense')::bigint, 25000::bigint,
  'with the pro-labore and the taxes outside the budget, never the profits');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select throws_ok(format($$ select api.fin_budget_save(%L, '[]'::jsonb, 1) $$, current_setting('tests.month')),
  '42501', 'not_allowed', 'who enters does not write the budget');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select is(api.fin_report(current_setting('tests.month')::date), null::jsonb, 'a person at "costs" reads no report');
select is(api.fin_forecast(), null::jsonb, 'nor the weeks');
select tests.sign_out();

-- ---------- Closing a month ----------

select tests.sign_in(tests.id('control_a'));
select throws_ok(format('select api.fin_month_close(%L)', current_setting('tests.month')), '42501', 'not_allowed',
  'who enters does not close a month');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.fin_month_close(%L)', current_setting('tests.today')), '22023', 'month_open',
  'a month still going is never closed');
select throws_ok(format('select api.fin_month_close(%L)', current_setting('tests.month')), '22023', 'not_green',
  'nor one whose list is not green');
select api.fin_money_apart(tests.id('client_entry'), true);
select lives_ok(format('select api.fin_month_close(%L)', current_setting('tests.month')),
  'who configures closes the month once its list is green');
select results_eq(format('select by_one, rule, closed_by from fin.closings where org_id = %L', tests.id('firm_a')),
  format($$ values (false, null::text, %L::uuid) $$, tests.id('person_a')), 'as their own closing');
select throws_ok(format('select api.fin_month_close(%L)', current_setting('tests.month')), '22023', 'already_closed',
  'once');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select throws_ok(format($$ select api.fin_entry_save(jsonb_build_object('kind', 'expense', 'account_id', %L,
    'cents', '1000', 'category_id', %L, 'occurred_on', %L)) $$,
    tests.id('cash_a'), tests.id('c_rent'), current_setting('tests.day')),
  '22023', 'month_closed', 'a closed month refuses a person''s entry');
select throws_ok(format('select api.fin_entry_cancel(%L, %L)', tests.id('client_entry'), 'Foi engano'),
  '22023', 'month_closed', 'and a cancellation');
select tests.sign_out();

select throws_ok(format($$ insert into fin.entries (org_id, account_id, kind, cents, category_id, occurred_on,
    competence_on) values (%L, %L, 'expense', -1000, %L, %L, %L) $$, tests.id('firm_a'), tests.id('cash_a'),
    tests.id('c_rent'), current_setting('tests.day'), current_setting('tests.month')),
  '22023', 'month_closed', 'the trigger keeps every other path honest');
select lives_ok(format($$ insert into fin.entries (org_id, account_id, kind, cents, category_id, occurred_on,
    competence_on, source, by_one, created_at) values (%L, %L, 'expense', -1000, %L, %L, %L, 'one', true,
    now() + interval '1 minute') $$, tests.id('firm_a'), tests.id('cash_a'), tests.id('c_bank'),
    current_setting('tests.day'), current_setting('tests.month')),
  'OneJur''s entries from a statement still come in');

select tests.sign_in(tests.id('person_a'));
select is((api.fin_report(current_setting('tests.month')::date) -> 'closing' ->> 'changed_after')::int, 1, 'and the report says one came after it closed');
select throws_ok(format('select api.fin_month_reopen(%L, %L)', current_setting('tests.month'), 'x'), '22023', 'reason',
  'reopening needs its reason');
select lives_ok(format('select api.fin_month_reopen(%L, %L)', current_setting('tests.month'), 'Faltou uma nota'),
  'who configures reopens the month');
select is((api.fin_report(current_setting('tests.month')::date) -> 'closing' ->> 'reopen_reason'), 'Faltou uma nota', 'the report says why');
select is((select count(*)::int from ops.audit_events where org_id = tests.id('firm_a')
           and action in ('fin.month_closed', 'fin.month_reopened')
           and metadata = jsonb_build_object('month', to_char(current_setting('tests.month')::date, 'YYYY-MM'))), 2,
  'both on the record with the month alone');
select tests.sign_out();

select is(worker.finance_close_month(tests.id('firm_a'), current_setting('tests.month')::date, 'fechamento-do-mes-v1'),
  false, 'OneJur never closes a month a person reopened');

select tests.sign_in(tests.id('person_b'));
select api.fin_open_books(current_setting('tests.today')::date - 70);
select tests.sign_out();
select ok((select count(*) from jsonb_array_elements(worker.finance_close_candidates(current_setting('tests.month')::date))) = 2,
  'OneJur reads on the 25th every firm whose books were open in the month');
select is(worker.finance_close_month(tests.id('firm_b'), current_setting('tests.month')::date, 'fechamento-do-mes-v1'),
  true, 'and closes a green month nobody touched');
select results_eq(format('select by_one, rule from fin.closings where org_id = %L', tests.id('firm_b')),
  $$ values (true, 'fechamento-do-mes-v1') $$, 'as its own, with the rule''s version');
select is((select count(*)::int from ops.work_ledger where org_id = tests.id('firm_b') and kind = 'fin.month_closed'), 1,
  'counted as OneJur''s work');
select is((select actor_type from ops.audit_events where org_id = tests.id('firm_b') and action = 'fin.month_closed'),
  'system', 'on the record as the system''s');

-- ---------- The file of the entries ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.fin_entries_export('todos', null, 'xlsx') $$, '42501', 'not_allowed',
  'a person at "costs" takes no file of the entries');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select throws_ok($$ select api.fin_entries_export('todos', null, 'csv') $$, '22023', 'format', 'Excel or PDF only');
select is((api.fin_entries_export('todos', 'Cliente Teste', 'xlsx') ->> 'count')::int, 1, 'the whole view, with the search');
select tests.sign_out();
select is((select metadata from ops.audit_events where action = 'fin.entries_exported' and org_id = tests.id('firm_a')),
  '{"rows": 1, "format": "xlsx"}'::jsonb, 'on the record with the format and how many, never what was searched');
update ref.settings set value = value || '{"exports_daily": 1}'::jsonb where key = 'finance';
select tests.sign_in(tests.id('control_a'));
select throws_ok($$ select api.fin_entries_export('todos', null, 'pdf') $$, '54000', 'daily_limit',
  'within the day''s limit');
select tests.sign_out();

-- ---------- The accountant and the package ----------

select tests.sign_in(tests.id('control_a'));
select throws_ok($$ select api.fin_accountant_save('{"name": "Contadora Teste", "email": "contadora@exemplo.test"}'::jsonb) $$,
  '42501', 'not_allowed', 'who enters does not register the accountant');
select throws_ok(format('select api.fin_package_send(%L)', current_setting('tests.month')), '22023', 'no_accountant',
  'nor sends a package with no accountant');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.fin_accountant_save('{"name": "Contadora Teste", "email": "contadora"}'::jsonb) $$,
  '22023', 'accountant_email', 'the accountant''s e-mail is one');
select lives_ok($$ select api.fin_accountant_save('{"name": "Contadora Teste", "email": "Contadora@Exemplo.test",
  "crc": "GO-012345/O"}'::jsonb) $$, 'who configures registers the accountant');
select is(api.fin_accountant() ->> 'email', 'contadora@exemplo.test', 'the address is kept as typed, in small letters');
select tests.sign_out();

select tests.sign_in(tests.id('control_a'));
select is(api.fin_package_send(current_setting('tests.month')::date) ->> 'email', 'contadora@exemplo.test',
  'who enters sends the month''s package, only to the accountant');
select tests.sign_out();
select set_config('tests.notice', (select id::text from ops.outbound_notices where kind = 'fin.accountant_package'), true);
select is((select count(*)::int from ops.jobs where kind = 'fin.accountant_package'
           and key = current_setting('tests.notice')), 1, 'the worker is asked to write and send it');
select is(worker.reconcile_email_send() >= 0 and not exists (
  select 1 from ops.jobs where kind = 'ops.email_send' and key = current_setting('tests.notice')), true,
  'the platform''s e-mail net leaves it to its own job');
select ok(worker.finance_package_read(tests.id('firm_a'), to_char(current_setting('tests.month')::date, 'YYYY-MM'),
  tests.id('control_a'))::text not like '%Cliente Teste%', 'the package carries no client''s name');
select is(jsonb_array_length(worker.finance_package_read(tests.id('firm_a'),
  to_char(current_setting('tests.month')::date, 'YYYY-MM'), tests.id('control_a')) -> 'movement'), 7,
  'and the whole movement of the month');
select is(worker.finance_package_read(tests.id('firm_a'), to_char(current_setting('tests.month')::date, 'YYYY-MM'),
  tests.id('control_a')) ->> 'sender_email', 'controladoria.a@exemplo.test', 'the reply goes to who sent it');
select is(worker.finance_package_done(current_setting('tests.notice')::bigint, 'sent', 'simulated'), true,
  'the send ends');
select tests.sign_in(tests.id('person_a'));
select is(api.fin_package_sends(current_setting('tests.month')::date) -> 0 ->> 'state', 'sent',
  'and the page reads that it went');
select tests.sign_out();

-- ---------- Six years ----------

insert into fin.entries (org_id, account_id, kind, cents, category_id, counterparty, description, occurred_on,
                         competence_on)
values (tests.id('firm_a'), tests.id('cash_a'), 'income', 7000, tests.id('c_other'), 'Quem Antigo',
        'Algo antigo', current_setting('tests.today')::date - interval '6 years 1 day',
        date_trunc('month', current_setting('tests.today')::date - interval '6 years 1 day'));
select is(worker.retention('livros'), 1, 'past six years a movement forgets who it was of');
select results_eq(format($$ select counterparty, description, cents from fin.entries
                            where org_id = %L and cents = 7000 $$, tests.id('firm_a')),
  $$ values (null::text, null::text, 7000::bigint) $$, 'and keeps its value');
select is((select count(*)::int from fin.entries where org_id = tests.id('firm_a') and counterparty = 'Cliente Teste'),
  1, 'a movement within its years keeps who it was of');

-- ---------- Firm B ----------

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from jsonb_array_elements(api.fin_report(current_setting('tests.month')::date) -> 'current' -> 'dre')), 0,
  'firm B reads nothing of firm A''s books');
select tests.sign_out();

select * from finish();
