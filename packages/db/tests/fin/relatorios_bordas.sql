-- The books' edges with the rest of OneJur (docs/PLANO.md F10; FI-076, FI-079, FI-080, FI-082, FI-088), with two
-- firms: a client is "Inadimplente" by a bill to receive past its day that they answer for (named on it, an adult
-- author with no guardian, or the guardian of a minor), never by a success fee OneJur wrote from an alvará nor by a
-- bill to pay, never with the value, and only once the firm opened its books; the nightly check writes it again as time
-- passes and counts the accounts whose state drifted; "Valores em atraso" only to who reads the books; the books'
-- two sheets in the whole portfolio; the books' acts in "Trabalho do OneJur" only to who reads the books; and erasing a
-- test firm's data keeps the books.
select plan(30);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 30);
select tests.keep('cash_a', api.fin_account_save(null, '{"kind": "cash", "name": "Caixa"}'::jsonb));
select tests.sign_out();

insert into core.people (org_id, full_name) values (tests.id('firm_a'), 'Ana Autora Teste') returning tests.keep('ana', id);
insert into core.people (org_id, full_name, birth_date) values (tests.id('firm_a'), 'Bia Menor Teste', '2016-05-01')
returning tests.keep('bia', id);
insert into core.people (org_id, full_name) values (tests.id('firm_a'), 'Gil Guardião Teste') returning tests.keep('gil', id);
insert into core.people (org_id, full_name) values (tests.id('firm_a'), 'Caio Nome Teste') returning tests.keep('caio', id);
insert into core.people (org_id, full_name) values (tests.id('firm_b'), 'Duda Outra Teste') returning tests.keep('duda', id);
insert into cases.cases (org_id, number, origin, opened_by) values (tests.id('firm_a'), 1, 'hand', tests.id('person_a'))
returning tests.keep('case_1', id);
insert into cases.cases (org_id, number, origin, opened_by) values (tests.id('firm_a'), 2, 'hand', tests.id('person_a'))
returning tests.keep('case_2', id);
insert into cases.parties (case_id, org_id, person_id, role, position)
values (tests.id('case_1'), tests.id('firm_a'), tests.id('ana'), 'author', 1),
       (tests.id('case_2'), tests.id('firm_a'), tests.id('bia'), 'author', 1);
insert into cases.parties (case_id, org_id, person_id, role, guardian_of, position)
select tests.id('case_2'), tests.id('firm_a'), tests.id('gil'), 'guardian', x.id, 2
from cases.parties x where x.case_id = tests.id('case_2') and x.person_id = tests.id('bia');

create function pg_temp.bill(p_key text, p_direction text, p_case uuid, p_person uuid, p_days int, p_source text)
returns uuid
language sql as $$
  with b as (
    insert into fin.bills (org_id, direction, case_id, person_id, cents, due_on, competence_on, source, by_one,
                           counterparty)
    values (tests.id('firm_a'), p_direction, p_case, p_person, 10000,
            current_setting('tests.today')::date + p_days,
            date_trunc('month', current_setting('tests.today')::date + p_days), p_source, p_source = 'success',
            'Devedor Teste')
    returning id)
  select tests.keep(p_key, b.id) from b
$$;
select pg_temp.bill('b_ana', 'receive', tests.id('case_1'), null, -1, 'fees');
select pg_temp.bill('b_minor', 'receive', tests.id('case_2'), null, -3, 'fees');
select pg_temp.bill('b_success', 'receive', tests.id('case_1'), null, -10, 'success');
select pg_temp.bill('b_caio', 'receive', null, tests.id('caio'), 1, 'manual');
select pg_temp.bill('b_pay', 'pay', tests.id('case_1'), null, -5, 'manual');
select private.finance_person_overdue(id) from fin.bills where org_id = tests.id('firm_a');

-- ---------- The client's state ----------

select is((select overdue_since from core.people where id = tests.id('ana')), current_setting('tests.today')::date - 1,
  'an adult author owes the bill of their case past its day');
select is((select overdue_since from core.people where id = tests.id('gil')), current_setting('tests.today')::date - 3,
  'a minor''s bill is their guardian''s');
select is((select overdue_since from core.people where id = tests.id('bia')), null::date, 'never the minor''s');
select is((select overdue_since from core.people where id = tests.id('caio')), null::date,
  'a bill not yet due makes nobody late');
select isnt((select overdue_since from core.people where id = tests.id('ana')), current_setting('tests.today')::date - 10,
  'a success fee OneJur wrote from an alvará is never a client''s debt, nor a bill to pay');

select tests.sign_in(tests.id('person_a'));
select is((select overdue from api.people_list('todos', 'Ana', 1, 25)), true, 'Pessoas says Inadimplente');
select is((select overdue from api.people_list('todos', 'Caio', 1, 25)), false, 'and nothing of who owes nothing late');
select is(api.person_page(tests.id('ana')) -> 'person' -> 'overdue',
  jsonb_build_object('since', current_setting('tests.today')::date - 1, 'books', true),
  'the person''s page says since when, never the value, and the way to the books to who reads them');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select is(api.person_page(tests.id('ana')) -> 'person' -> 'overdue' ->> 'books', 'false',
  'who does not read the books sees the state, not the way to them');
select is(api.fin_overdue(), null::jsonb, 'nor "Valores em atraso"');
select tests.sign_out();

update fin.bills set status = 'cancelled', closed_reason = 'Acordo desfeito' where id = tests.id('b_ana');
select private.finance_person_overdue(tests.id('b_ana'));
select is((select overdue_since from core.people where id = tests.id('ana')), null::date,
  'a bill no longer open clears the state');

update core.people set overdue_since = current_setting('tests.today')::date - 2 where id = tests.id('duda');
select tests.sign_in(tests.id('person_b'));
select is((select overdue from api.people_list('todos', 'Duda', 1, 25)), false,
  'a firm whose books are closed says nothing of it');
select tests.sign_out();

-- ---------- The nightly check ----------

update fin.bills set due_on = current_setting('tests.today')::date - 1 where id = tests.id('b_caio');
update fin.account_state set balance_cents = balance_cents + 1 where account_id = tests.id('cash_a');
select set_config('tests.reconciled', worker.finance_reconcile()::text, true);
select is((current_setting('tests.reconciled')::jsonb ->> 'drifted')::int, 1, 'the nightly check counts what drifted');
select is((select balance_cents from fin.account_state where account_id = tests.id('cash_a')), 0::bigint,
  'and writes the account''s state again');
select is((select overdue_since from core.people where id = tests.id('caio')), current_setting('tests.today')::date - 1,
  'a bill that fell due with the day alone makes its client late');
select is((select overdue_since from core.people where id = tests.id('duda')), null::date,
  'and a state with no bill behind it is cleared');
select is((select count(*)::int from ops.alerts where kind = 'finance_reconciled'), 1, 'the drift is said to the operator');

-- ---------- "Valores em atraso" ----------

select tests.sign_in(tests.id('person_a'));
select is((api.fin_overdue() ->> 'count')::int, 3, 'how many bills to receive are late');
select is((api.fin_overdue() ->> 'oldest')::date, current_setting('tests.today')::date - 10, 'the oldest''s day');
select is(jsonb_array_length(api.fin_overdue() -> 'first'), 2, 'and the two oldest');

-- ---------- The whole portfolio ----------

select tests.sign_out();
select is((private.portfolio_counts(tests.id('firm_a')) ->> 'contas')::int, 5, 'the portfolio counts the bills');
select is((private.portfolio_counts(tests.id('firm_a')) ->> 'lancamentos')::int, 0, 'and the entries');
select tests.sign_in(tests.id('person_a'));
select set_config('tests.export', api.portfolio_begin() ->> 'export', true);
select is(jsonb_array_length(api.portfolio_page(current_setting('tests.export')::bigint, 'contas', 0) -> 'rows'), 5,
  'the sheet contas holds every bill');
select is(api.portfolio_page(current_setting('tests.export')::bigint, 'contas', 0) -> 'rows' -> 0 ->> 'counterparty',
  'Devedor Teste', 'with who it is of');
select tests.sign_out();

-- ---------- What OneJur did ----------

select private.record_work('fin.month_closed', tests.id('firm_a'), null, 'fin_month', '2099-01');
select tests.sign_in(tests.id('lawyer_a'));
select is((select count(*)::int from jsonb_array_elements(api.work_page() -> 'kinds') k
           where k ->> 'family' = 'financeiro'), 0, 'the books'' acts are not said to who does not read the books');
select is((select count(*)::int from jsonb_array_elements(api.work_timeline(now() - interval '1 day') -> 'lines') l
           where l ->> 'kind' like 'fin.%'), 0, 'not even on the Hoje');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select ok((select count(*)::int from jsonb_array_elements(api.work_page() -> 'kinds') k
           where k ->> 'family' = 'financeiro') > 0, 'and are to who reads them');
select tests.sign_out();

-- ---------- A test firm's data ----------

insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
select tests.id('firm_a'), p.key, 'founding', '{}', now() from (select key from billing.plans limit 1) p;
insert into ops.import_batches (org_id, kind) values (tests.id('firm_a'), 'portfolio') returning tests.keep('batch', id);
update fin.bills set import_id = tests.id('batch') where id = tests.id('b_minor');
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.clear_test_data('apagar') $$, 'who decides erases the test firm''s data');
select tests.sign_out();
select results_eq(format('select count(*)::int, count(import_id)::int from fin.bills where org_id = %L', tests.id('firm_a')),
  $$ values (5, 0) $$, 'the books keep every bill, the link to what was erased lost');
select is_empty($$ select table_name from ops.mark_sources where test_data and (table_name like 'fin.%'
                   or table_name = 'docs.files') $$, 'no table of the books, nor the files, is test data');

select * from finish();
