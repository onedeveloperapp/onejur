-- The platform's usage events (parity OP-035), with two firms: the events the acts of F1 write (an account created, a
-- firm founded, an invitation accepted), each with who did it and nothing of anyone; a kind outside the vocabulary
-- counted as an alert while the act goes on; a test firm's events told apart; the daily fold, which a second run leaves as it was; the operator's
-- read of the summary; and nobody of a firm reads the events or the summary.
select plan(14);

select tests.two_firms();
select tests.operator();

-- ---------- What the acts write ----------

select is(
  (select count(*)::int from analytics.usage_events where kind = 'conta.criada'),
  3,
  'each account created is an event, the operator''s included'
);
select is(
  (select actor from analytics.usage_events where kind = 'conta.criada' limit 1),
  'pessoa',
  'an account is created by a person, even through the server'
);
select is(
  (select array_agg(column_name::text order by column_name::text) from information_schema.columns
   where table_schema = 'analytics' and table_name = 'usage_events'),
  array['actor', 'at', 'id', 'is_test', 'kind', 'module_key', 'source'],
  'an event holds nothing of anyone: no firm, no person, no text'
);

select tests.keep('founder', tests.person('fundadora.c'));
select tests.as_operator();
create temp table founding as select * from admin.invite_founder('fundadora.c@exemplo.test', 'Escritório de Teste C');
grant select on founding to public;
select tests.sign_out();
select tests.sign_in(tests.id('founder'));
select lives_ok(
  $$ select api.found_firm((select invitation_id from founding), 'Escritório de Teste C', 'socio') $$,
  'founding a firm'
);
select tests.sign_out();
select results_eq(
  $$ select kind, actor from analytics.usage_events where kind = 'escritorio.criado' $$,
  $$ values ('escritorio.criado', 'pessoa') $$,
  'writes the event of a firm founded, by a person'
);

-- ---------- A test firm's events are told apart ----------

select private.usage_event('checkout.iniciado', tests.id('firm_a'));
select is(
  (select is_test from analytics.usage_events where kind = 'checkout.iniciado'),
  false,
  'what a firm does is no test'
);
insert into core.firm_entitlements (org_id, plan_key, source, limits, test_since)
select tests.id('firm_b'), p.key, 'courtesy', '{}', now() from billing.plans p limit 1;
select private.usage_event('assinatura.ativa', tests.id('firm_b'));
select is(
  (select is_test from analytics.usage_events where kind = 'assinatura.ativa'),
  true,
  'what a firm the operator marked as a test does is told apart'
);

-- ---------- The event never brings down the act ----------

select lives_ok(
  $$ select private.usage_event('palavra.fora') $$,
  'a kind outside the vocabulary does not fail the act that writes it'
);
select is(
  (select sum(count)::int from ops.alerts where kind = 'analytics' and key = 'usage_event_failed'),
  1,
  'and is counted as an alert for the operator'
);

-- ---------- The daily fold ----------

select tests.as_worker();
select ok(worker.usage_rollup() >= 2, 'the fold counts the last days of Brasília');
select tests.sign_out();
select results_eq(
  $$ select kind, actor, count from analytics.usage_daily where kind = 'conta.criada' $$,
  $$ values ('conta.criada', 'pessoa', 4) $$,
  'the day''s accounts, folded by who did it'
);
select tests.as_worker();
select worker.usage_rollup();
select tests.sign_out();
select is(
  (select sum(count)::int from analytics.usage_daily where kind = 'conta.criada'),
  4,
  'a second fold leaves the summary as it was'
);

-- ---------- Who reads it ----------

select tests.as_operator();
select results_eq(
  $$ select kind, actor, is_test, count from admin.usage_daily(30) where kind = 'escritorio.criado' $$,
  $$ values ('escritorio.criado', 'pessoa', false, 1) $$,
  'the operator reads the summary, each event with its words'
);
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from admin.usage_daily(30) $$, '42501', null,
  'a person of a firm reads no summary');

select * from finish();
