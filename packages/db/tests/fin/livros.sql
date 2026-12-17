-- The books' base (docs/PLANO.md F10; FI-001 to FI-011, FI-077), with two firms: who decides for the firm configures
-- always and gives the others their level, never to themself nor to who decides; nobody else opens the books; never
-- without the second factor nor in a support visit, which reads none of the books; opening copies the platform's chart
-- and makes a cost center per area; accounts, categories and centers are archived with a reason and come back; an
-- entry carries its kind's sign, its category of the kind's sort and a day from the books' first one; a transfer is two
-- legs; a client's money in an account of the firm's own waits to be set apart; a cancellation needs its reason and
-- takes both legs of a transfer; the accounts' state follows every write; a person at "costs" reads no entry; and firm
-- B reads nothing of firm A's books.
select plan(51);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('control_a', tests.person('controladoria.a'));
select tests.member(tests.id('firm_a'), tests.id('control_a'), 'controladoria');
insert into core.firm_areas (org_id, name, source)
values (tests.id('firm_a'), 'Consumidor', 'person'), (tests.id('firm_a'), 'Família', 'person');

-- ---------- Levels and who opens ----------

select tests.sign_in(tests.id('person_a'));
select is(private.finance_level(), 'configure', 'who decides for the firm configures the books always');
select is((select books from api.my_viewer()), 'configure', 'and the viewer says so');
select is((select books_open from api.my_viewer()), false, 'the books start closed');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select is(private.finance_level(), 'costs', 'everybody else starts at the cases'' costs');
select throws_ok($$ select api.fin_open_books(current_setting('tests.today')::date) $$, '42501', 'not_allowed',
  'a lawyer does not open the books');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.fin_open_books(current_setting('tests.today')::date) $$, '42501', 'factor_due',
  'never without the second factor');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select is(private.finance_level(), 'none', 'a support visit reads none of the books');
select throws_ok($$ select api.fin_open_books(current_setting('tests.today')::date) $$, '42501', 'in_visit',
  'and opens nothing');
select set_config('app.visit', '', true);
select throws_ok($$ select api.fin_entry_save('{}'::jsonb) $$, '42501', 'books_closed',
  'nothing is written in closed books');
select throws_ok($$ select api.fin_open_books(current_setting('tests.today')::date - 365 * 6) $$, '22023', 'first_day',
  'the first day goes back at most five years');
select is(api.fin_open_books(current_setting('tests.today')::date - 40), '{"ok": true, "first": true}'::jsonb,
  'who decides opens the books');
select is((select count(*)::int from fin.categories where org_id = tests.id('firm_a')), 27,
  'the platform''s chart is copied into the firm''s categories');
select is((select array_agg(name order by name) from fin.cost_centers where org_id = tests.id('firm_a')),
  array['Consumidor', 'Família'], 'a cost center for each area of the firm');
select is(api.fin_open_books(current_setting('tests.today')::date - 30), '{"ok": true, "first": false}'::jsonb,
  'the first day is said again while nothing was written');
select is((select books_open from api.my_viewer()), true, 'the viewer says the books are open');

-- ---------- Who reads at which level ----------

select throws_ok(format('select api.fin_access_set(%L, %L)', tests.id('person_a'), 'view'), '22023', 'own_access',
  'nobody gives themself a level');
select lives_ok(format('select api.fin_access_set(%L, %L)', tests.id('control_a'), 'operate'),
  'who decides lets the controladoria enter and reconcile');
select is((select level from api.fin_people() where user_id = tests.id('control_a')), 'operate',
  'and the list says so');
select is((select level from api.fin_people() where user_id = tests.id('person_a')), 'configure',
  'who decides is said to configure');
select is((select count(*)::int from ops.audit_events where action = 'fin.access_set'
           and metadata = '{"after": "operate", "before": "costs"}'::jsonb), 1, 'before and after on the record');

-- ---------- Registers ----------

select is((select (r ->> 'accounts_ever')::boolean from api.fin_home() r), false,
  'books open with no account: their own setup still asks the first one');

select throws_ok($$ select api.fin_account_save(null, '{"kind": "card", "name": "Cartão"}'::jsonb) $$, '22023', 'days',
  'a card needs the days its bill closes and falls due');
select throws_ok($$ select api.fin_account_save(null, '{"kind": "bank", "name": "Banco", "number_tail": "12345-678901"}'::jsonb) $$,
  '22023', 'number_tail', 'of a number only its last digits');
select tests.keep('bank_a', api.fin_account_save(null,
  '{"kind": "bank", "name": "Conta principal", "institution": "Banco Teste", "number_tail": "4521", "opening_cents": "100000"}'::jsonb));
select tests.keep('cash_a', api.fin_account_save(null, '{"kind": "cash", "name": "Caixa"}'::jsonb));
select tests.keep('custody_a', api.fin_account_save(null, '{"kind": "custody", "name": "Custódia"}'::jsonb));
select is((select balance_cents from fin.account_state where account_id = tests.id('bank_a')), 100000::bigint,
  'an account''s state starts at its first day''s balance');
select is((select (r ->> 'accounts_ever')::boolean from api.fin_home() r), true, 'and with one, the setup is done');
select tests.keep('cat_income', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'receita.contratuais'));
select tests.keep('cat_rent', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'despesa.aluguel'));
select tests.keep('cat_client', (select id from fin.categories where org_id = tests.id('firm_a') and code = 'cliente.recebido'));
select tests.keep('cat_mine', api.fin_category_save(null, 'expense', 'Cursos', 'despesa', 'operacional'));
select throws_ok(format('select api.fin_archive(%L, %L, %L)', 'category', tests.id('cat_mine'), 'x'), '22023', 'reason',
  'archiving needs a reason');
select lives_ok(format('select api.fin_archive(%L, %L, %L)', 'category', tests.id('cat_mine'), 'Não usamos mais'),
  'a category is archived with its reason');
select lives_ok(format('select api.fin_archive(%L, %L, null)', 'category', tests.id('cat_mine')),
  'and comes back with none');
select tests.sign_out();

-- ---------- Entries ----------

select tests.sign_in(tests.id('control_a'));
select throws_ok(format($$ select api.fin_account_save(null, '{"kind": "cash", "name": "Outro"}'::jsonb) $$),
  '42501', 'not_allowed', 'who enters does not configure');
select throws_ok(format($$ select api.fin_entry_save(jsonb_build_object('kind', 'income', 'account_id', %L,
    'cents', '50000', 'category_id', %L, 'occurred_on', current_setting('tests.today')::date)) $$,
    tests.id('bank_a'), tests.id('cat_rent')),
  '22023', 'category', 'an income takes an income''s category');
select throws_ok(format($$ select api.fin_entry_save(jsonb_build_object('kind', 'income', 'account_id', %L,
    'cents', '50000', 'category_id', %L, 'occurred_on', current_setting('tests.today')::date - 60)) $$,
    tests.id('bank_a'), tests.id('cat_income')),
  '22023', 'day', 'no day before the books'' first one');
select lives_ok(format($$ select api.fin_entry_save(jsonb_build_object('kind', 'income', 'account_id', %L,
    'cents', '50000', 'category_id', %L, 'occurred_on', current_setting('tests.today')::date, 'counterparty', 'Cliente Teste')) $$,
    tests.id('bank_a'), tests.id('cat_income')), 'an income is written');
select lives_ok(format($$ select api.fin_entry_save(jsonb_build_object('kind', 'expense', 'account_id', %L,
    'cents', '20000', 'category_id', %L, 'occurred_on', current_setting('tests.today')::date)) $$,
    tests.id('bank_a'), tests.id('cat_rent')), 'an expense is written');
select is((select cents from fin.entries where org_id = tests.id('firm_a') and kind = 'expense'), -20000::bigint,
  'an expense goes out with its sign');
select set_config('tests.transfer', api.fin_entry_save(jsonb_build_object('kind', 'transfer', 'account_id',
  tests.id('bank_a'), 'to_account_id', tests.id('cash_a'), 'cents', '10000', 'occurred_on', current_setting('tests.today')::date))::text, true);
select is((select count(*)::int from fin.entries
           where transfer_id = (current_setting('tests.transfer')::jsonb ->> 'transfer')::uuid), 2,
  'a transfer is two legs of the same id');
select is((select balance_cents from fin.account_state where account_id = tests.id('bank_a')),
  (100000 + 50000 - 20000 - 10000)::bigint, 'the account''s state follows every write');
select lives_ok(format($$ select api.fin_entry_save(jsonb_build_object('kind', 'client_money', 'way', 'in',
    'account_id', %L, 'cents', '300000', 'category_id', %L, 'occurred_on', current_setting('tests.today')::date)) $$,
    tests.id('bank_a'), tests.id('cat_client')), 'a client''s money comes into the firm''s own account');
select is((select detail from ops.attention where kind = 'fin.dinheiro_a_separar' and org_id = tests.id('firm_a')),
  '{"cents": 300000, "count": 1}'::jsonb, 'and waits to be set apart');
select lives_ok(format('select api.fin_money_apart(%L, true)',
  (select id from fin.entries where org_id = tests.id('firm_a') and kind = 'client_money')), 'a person sets it apart');
select is((select count(*)::int from ops.attention where kind = 'fin.dinheiro_a_separar'), 0,
  'and nothing waits of it any more');
select throws_ok(format('select api.fin_entry_cancel(%L, %L)',
  (select id from fin.entries where org_id = tests.id('firm_a') and kind = 'transfer' and cents < 0), 'x'),
  '22023', 'reason', 'a cancellation needs its reason');
select lives_ok(format('select api.fin_entry_cancel(%L, %L)',
  (select id from fin.entries where org_id = tests.id('firm_a') and kind = 'transfer' and cents < 0), 'Foi engano'),
  'a transfer is cancelled with its reason');
select is((select count(*)::int from fin.entries where org_id = tests.id('firm_a') and kind = 'transfer'
           and cancelled_at is not null), 2, 'with both its legs');
select is((select (r -> 'numbers' ->> 'balance')::bigint from api.fin_home() r), (100000 + 50000 - 20000 + 300000)::bigint,
  'the home''s balance leaves the cancelled out');
-- The books opened 30 days ago: the month before is compared only where its first day is not before theirs.
select is((select jsonb_typeof(r -> 'numbers' -> 'income_before') from api.fin_home() r),
  case when (date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date
            < current_setting('tests.today')::date - 30 then 'null' else 'number' end,
  'a month before the books'' first day is never compared as a zero');
select is((select jsonb_typeof(r -> 'numbers' -> 'balance_before') from api.fin_home() r),
  case when least(((date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date
                   + (current_setting('tests.today')::date
                      - date_trunc('month', current_setting('tests.today')::date)::date))::date,
                  date_trunc('month', current_setting('tests.today')::date)::date - 1)
            < current_setting('tests.today')::date - 30 then 'null' else 'number' end,
  'nor a balance on a day before them');
select is((select todos from api.fin_entry_counts(null)), 3::bigint, 'the list counts what stays');
select is((select cancelados from api.fin_entry_counts(null)), 2::bigint, 'and the cancelled apart');
select tests.sign_out();

-- ---------- Who reads nothing ----------

select tests.sign_in(tests.id('lawyer_a'));
select is((select count(*)::int from api.fin_entries('todos', null, 1, 100)), 0, 'a person at "costs" reads no entry');
select is(api.fin_home(), null::jsonb, 'nor the books'' home');
select tests.sign_out();

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from api.fin_entries('todos', null, 1, 100)), 0, 'firm B reads nothing of firm A''s');
select tests.sign_out();

select * from finish();
