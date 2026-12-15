-- A firm deleted takes its books with it (parity OP-016, ID-047; F10): its accounts, categories, entries with the
-- receipt kept, bills and their payments, a statement and its lines, a case's costs with their receipt, an invoice, a
-- client's paper; a file of the books is still never taken back alone while something of the books names it. Two
-- firms: the other keeps its books.
select plan(4);

select tests.two_firms();

create function pg_temp.file(p_firm uuid, p_purpose text) returns uuid language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'arquivo',
    'application/pdf', 10, repeat('a', 64), 'stored', now(), now());
  return v;
end
$$;

create function pg_temp.books(p_firm uuid, p_person uuid) returns void language plpgsql as $$
declare
  acc uuid;
  cat uuid;
  ent uuid;
  bil uuid;
  stm uuid;
  cas uuid;
  pay uuid;
begin
  insert into fin.firm_settings (org_id, opened_on, opened_at, opened_by) values (p_firm, current_date - 30, now(), p_person);
  insert into fin.categories (org_id, kind, name, code) values (p_firm, 'income', 'Honorários', 'receita.contratuais')
  returning id into cat;
  insert into fin.accounts (org_id, kind, name) values (p_firm, 'bank', 'Banco') returning id into acc;
  insert into cases.cases (org_id, number, origin, opened_by) values (p_firm, 1, 'hand', p_person) returning id into cas;
  insert into fin.entries (org_id, account_id, kind, cents, category_id, occurred_on, competence_on, case_id, file_id)
  values (p_firm, acc, 'income', 1000, cat, current_date, current_date, cas, pg_temp.file(p_firm, 'books'))
  returning id into ent;
  insert into fin.bills (org_id, direction, category_id, cents, due_on, competence_on, case_id, file_id)
  values (p_firm, 'receive', cat, 1000, current_date, current_date, cas, pg_temp.file(p_firm, 'books'))
  returning id into bil;
  insert into fin.bill_payments (org_id, bill_id, entry_id, paid_on, base_cents)
  values (p_firm, bil, ent, current_date, 1000) returning id into pay;
  insert into fin.statements (org_id, account_id, file_name, file_sha256, format)
  values (p_firm, acc, 'extrato.ofx', repeat('b', 64), 'ofx') returning id into stm;
  insert into fin.statement_lines (org_id, account_id, statement_id, posted_on, cents, line_key)
  values (p_firm, acc, stm, current_date, 1000, 'linha|id:1');
  insert into fin.case_costs (org_id, case_id, description, cents, spent_on, paid_by, file_id)
  values (p_firm, cas, 'Custas iniciais', 500, current_date, 'firm', pg_temp.file(p_firm, 'books'));
  insert into fin.invoices (org_id, entry_id, number, issued_on, file_id)
  values (p_firm, ent, '123', current_date, pg_temp.file(p_firm, 'books'));
  insert into fin.client_papers (org_id, kind, case_id, payment_id, payer, cents, paid_on, about)
  values (p_firm, 'recibo', cas, pay, 'Cliente Exemplo', 1000, current_date, 'Honorários');
end
$$;

select pg_temp.books(tests.id('firm_a'), tests.id('person_a'));
select pg_temp.books(tests.id('firm_b'), tests.id('person_b'));

select throws_ok(format($$ delete from docs.files where id = (select file_id from fin.entries where org_id = %L) $$,
  tests.id('firm_a')), '23503', null, 'a file of the books something names is never taken alone');

select set_config('app.erasure', 'on', true);
delete from ops.audit_events where org_id = tests.id('firm_a');
select lives_ok(format('delete from core.firms where id = %L', tests.id('firm_a')),
  'the firm goes with its books and their files');
select is((select count(*)::int from fin.entries where org_id = tests.id('firm_a')), 0, 'nothing of its books stays');
select is((select count(*)::int from fin.entries where org_id = tests.id('firm_b')), 1, 'firm B keeps its books');

select * from finish();
