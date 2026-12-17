-- The fee terms OneJur reads from the firm's own fee contract (parity FI-042), with two firms: a default contract model
-- that comes, for a firm that keeps its books in OneJur, has its reading wait in the queue, and nothing of a firm that
-- does not keep them; the worker reads the contract as it is now, and a contract written again while it read is read
-- again; what came of it keeps only the known fields within their bounds; who decides reads it through the books'
-- settings, of the contract as it is now, and asks again, within the day's readings, never a lawyer of the firm; the
-- hourly net brings a reading that lost its job back to the queue; nobody reads the table but through the books; and
-- firm B reaches nothing of firm A's.
select plan(21);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
insert into core.firm_operation (org_id, keeps_finance) values (tests.id('firm_a'), true)
on conflict (org_id) do update set keeps_finance = true;
select tests.sign_in(tests.id('person_a'));
select api.fin_open_books(current_setting('tests.today')::date - 30);
select tests.sign_out();
select set_config('app.actor', '', true);

-- ---------- The contract comes ----------

insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_a'), 'Contrato do escritório', 'contrato',
        'CONTRATANTE: [[CONTRATANTE]]. Entrada de R$ 1.500,00 na assinatura. Êxito de 30% do proveito.', true)
returning tests.keep('contract_a', id);
insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_b'), 'Contrato de B', 'contrato',
        'CONTRATANTE: [[CONTRATANTE]]. Êxito de 20% do proveito.', true);

select is((select status from fin.fee_terms_readings where org_id = tests.id('firm_a')), 'waiting',
  'a firm that keeps its books has its contract read');
select ok(exists (select 1 from ops.jobs where kind = 'fin.fee_terms_read' and key = tests.id('firm_a')::text),
  'the reading is in the queue');
select ok(not exists (select 1 from fin.fee_terms_readings where org_id = tests.id('firm_b')),
  'a firm that does not keep its books has nothing read');

-- ---------- The worker reads it ----------

select set_config('tests.hash_a', (select md5(body) from docs.models where id = tests.id('contract_a')), true);
select results_eq(
  $$ select t ->> 'name', t ->> 'hash', (t ->> 'body') like '%R$ 1.500,00%'
     from worker.fee_terms_read_target(tests.id('firm_a')) t $$,
  format($$ values ('Contrato do escritório', %L, true) $$, current_setting('tests.hash_a')),
  'the worker reads the contract as it is now');
select is(worker.fee_terms_read_target(tests.id('firm_b')), null::jsonb,
  'and nothing of a firm with no reading waiting');
select throws_ok(format($$ select worker.fee_terms_read_done(%L, null, %L, 'read', null,
    '{"entry_cents": 150000, "price": 1}'::jsonb, array['entry_cents'], '{}', null) $$,
    tests.id('firm_a'), current_setting('tests.hash_a')), '22023', 'fees_invalid',
  'a field the terms do not have is refused');
select throws_ok(format($$ select worker.fee_terms_read_done(%L, null, %L, 'read', null,
    '{"success_percent": 130}'::jsonb, array['success_percent'], '{}', null) $$,
    tests.id('firm_a'), current_setting('tests.hash_a')), '22023', 'fees_invalid',
  'and a percent above a hundred');
select is(worker.fee_terms_read_done(tests.id('firm_a'), null, md5('outro texto'), 'read', null, '{}'::jsonb,
    '{}', '{}', null), 'again', 'a contract written again while OneJur read it is read again');
select is(worker.fee_terms_read_done(tests.id('firm_a'), null, current_setting('tests.hash_a'), 'read', null,
    '{"entry_cents": 150000, "success_percent": 30}'::jsonb, array['entry_cents', 'success_percent'],
    array['success_min_cents'], 'Confira o mínimo do êxito.'), 'read', 'what the rule kept is kept');
select is(worker.fee_terms_read_done(tests.id('firm_a'), null, current_setting('tests.hash_a'), 'read', null,
    '{}'::jsonb, '{}', '{}', null), 'not_waiting', 'once');

-- ---------- Who decides reads it ----------

select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select r ->> 'status', (r -> 'current')::boolean, (r #>> '{fees,entry_cents}')::int, r ->> 'model',
            r ->> 'note', jsonb_array_length(r -> 'read')
     from (select api.fin_money_settings() -> 'reading' r) x $$,
  $$ values ('read', true, 150000, 'Contrato do escritório', 'Confira o mínimo do êxito.', 2) $$,
  'who decides reads the reading of the contract as it is now');
select is(api.fin_money_settings() ->> 'contract', 'Contrato do escritório', 'and the contract''s name');
select throws_ok($$ select * from fin.fee_terms_readings $$, '42501', null, 'nobody reads the table itself');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.fee_terms_read_ask() $$, '42501', 'not_allowed', 'a lawyer of the firm does not ask');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.fin_money_settings() ->> 'reading', null, 'firm B reads nothing of firm A''s reading');
select tests.sign_out();

-- ---------- The contract changes, and who decides asks again ----------

update docs.models set body = body || ' Multa de 2% e juros de 1% ao mês.', updated_at = now()
where id = tests.id('contract_a');
select is((select status from fin.fee_terms_readings where org_id = tests.id('firm_a')), 'waiting',
  'a contract written again is read again');
select tests.sign_in(tests.id('person_a'));
select is((api.fin_money_settings() -> 'reading' -> 'current')::boolean, true,
  'the reading that waits is of the contract as it is now');
select is(api.fee_terms_read_ask(), 'asked', 'who decides asks again');
select tests.sign_out();
update ref.settings set value = '0'::jsonb where key = 'fee_terms_readings_per_day';
insert into ai.runs (org_id, task, version_id, lane, input_hash)
select tests.id('firm_a'), 'financeiro.honorarios.leitura', v.id, 'ai-interactive', repeat('a', 64)
from ai.prompt_versions v where v.task = 'financeiro.honorarios.leitura' and v.is_active limit 1;
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.fee_terms_read_ask() $$, '22023', 'day_limit', 'within the day''s readings');
select tests.sign_out();
update ref.settings set value = '20'::jsonb where key = 'fee_terms_readings_per_day';

-- ---------- The hourly net ----------

delete from ops.jobs where kind = 'fin.fee_terms_read';
select ok(worker.reconcile_fee_terms_reading() >= 1, 'a reading that lost its job goes back to the queue');
update fin.fee_terms_readings set asked_at = now() - interval '2 hours' where org_id = tests.id('firm_a');
delete from ops.jobs where kind = 'fin.fee_terms_read';
select worker.reconcile_fee_terms_reading();
select results_eq(
  $$ select status, code from fin.fee_terms_readings where org_id = tests.id('firm_a') $$,
  $$ values ('failed', 'lost') $$, 'one asked hours ago with no job is lost, and the books offer to read again');

select * from finish();
