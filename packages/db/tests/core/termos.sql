-- The legal texts and their acceptance (parity ID-067, ID-A01, OP-024), the pictures of the rows (ID-066, OP-023) and
-- the modules a firm reads (ID-044), with two firms: only the operator publishes, and what is published is frozen; a
-- person owes the ones in force until they accept them, each version once; nothing is asked while none is published;
-- a change of a subscription keeps how it was; and a firm reads its own modules alone.
select plan(34);

select tests.two_firms();
select tests.operator();
select tests.keep('alone', tests.person('sozinha'));

create temp table texts (id uuid);
grant select, insert on texts to public;

-- ---------- With no text published, nothing is asked ----------

select tests.sign_in(tests.id('person_a'));
select is((select terms_due from api.my_viewer()), false, 'with no text published, nobody owes an acceptance');
select is((select count(*)::int from api.terms_asked()), 0, 'and there is none to show');
select results_eq(
  $$ select key, version from api.legal_text('termos') $$, $$ values ('termos'::text, null::int) $$,
  'the page of a text not published yet says its name alone'
);
select is((select count(*)::int from api.legal_text('outro')), 0, 'a text that does not exist is nothing');
select throws_ok($$ select * from core.consent_terms $$, '42501', null, 'nobody reads the table');
select throws_ok(
  $$ select admin.publish_consent_term('termos', 'Termos de uso', repeat('x', 60)) $$,
  '42501', null, 'a firm publishes no text'
);
select tests.sign_out();

-- ---------- The operator publishes, and it is frozen ----------

select tests.as_operator('aal1');
select throws_ok(
  $$ select admin.publish_consent_term('termos', 'Termos de uso', repeat('x', 60)) $$,
  '42501', 'not_operator', 'nor an operator without the second factor'
);
select tests.sign_out();
select tests.as_operator();
select throws_ok(
  $$ select admin.publish_consent_term('outro', 'Outro texto', repeat('x', 60)) $$,
  'P0002', 'kind_not_found', 'a kind that does not exist is refused'
);
select throws_ok(
  $$ select admin.publish_consent_term('termos', 'Termos de uso', 'curto') $$,
  '22023', 'term_body_invalid', 'a text too short is refused'
);
select is(
  admin.publish_consent_term('termos', 'Termos de uso', 'O primeiro texto dos termos de uso, com o que cada parte faz e deixa de fazer.'),
  1, 'the first version is 1'
);
select is(
  admin.publish_consent_term('cookies', 'Política de cookies', 'O texto dos cookies, que ninguém precisa aceitar para usar a plataforma.'),
  1, 'each kind counts its own'
);
select throws_ok(
  $$ select admin.publish_consent_term('termos', 'Termos de uso',
       'O primeiro texto dos termos de uso, com o que cada parte faz e deixa de fazer.') $$,
  '22023', 'term_unchanged', 'the same words again are refused'
);
select tests.sign_out();
select throws_ok(
  $$ update core.consent_terms set body = repeat('y', 60) where key = 'termos' $$,
  '42501', 'consent_term_immutable', 'what is published is frozen, whoever writes'
);

-- ---------- Each person accepts ----------

select tests.sign_in(tests.id('person_a'));
insert into texts select id from api.terms_asked();
select is((select count(*)::int from texts), 1, 'only the ones that are asked');
select is((select terms_due from api.my_viewer()), true, 'a person owes the one in force');
select is(api.accept_terms(array[gen_random_uuid()]), true, 'another id accepts nothing');
select is(api.accept_terms(array(select id from texts)), false, 'accepted, nothing is owed');
select is(api.accept_terms(array(select id from texts)), false, 'twice, the same');
select is((select terms_due from api.my_viewer()), false, 'and the gate opens');
select tests.sign_out();
select is(
  (select count(*)::int from core.consent_acceptances), 1, 'one acceptance, however many times it was given'
);
select results_eq(
  $$ select user_id, org_id, context from core.consent_acceptances $$,
  $$ values (tests.id('person_a'), tests.id('firm_a'), 'entrada'::text) $$,
  'with who, in which firm and where'
);
select throws_ok(
  $$ update core.consent_acceptances set accepted_at = now() - interval '1 year' $$,
  '42501', 'consent_history_immutable', 'an acceptance is never rewritten'
);
select tests.sign_in(tests.id('person_b'));
select is((select terms_due from api.my_viewer()), true, 'the other firm still owes it');
select tests.sign_out();
select tests.sign_in(tests.id('alone'));
select is((select terms_due from api.my_viewer()), true, 'and so does a person with no firm');
select tests.sign_out();
select tests.sign_in(tests.id('operator'));
select is((select terms_due from api.my_viewer()), false, 'an operator is asked nothing');
select tests.sign_out();

-- ---------- A new version is asked again; an account born with it owes nothing ----------

select tests.as_operator();
select is(
  admin.publish_consent_term('termos', 'Termos de uso', 'O segundo texto dos termos de uso, que muda o que cada parte faz.'),
  2, 'the next version is 2'
);
select is(
  (select array_agg(accepted order by version) from admin.consent_terms() where key = 'termos'), array[1, 0],
  'the console counts who accepted each version'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select terms_due from api.my_viewer()), true, 'a new version is asked again');
select is(api.accept_terms(array(select id from texts)), true, 'and the old one does not answer for it');
select tests.sign_out();
insert into auth.users (id, email, raw_user_meta_data)
select gen_random_uuid(), 'nova.termos@exemplo.test',
  jsonb_build_object('display_name', 'Nova Exemplo', 'accepted_terms',
    jsonb_build_array((select id from core.consent_terms where key = 'termos' and retired_at is null), 'lixo'));
select results_eq(
  $$ select a.context, t.version from core.consent_acceptances a join core.consent_terms t on t.id = a.term_id
     join auth.users u on u.id = a.user_id where u.email = 'nova.termos@exemplo.test' $$,
  $$ values ('cadastro'::text, 2) $$,
  'the sign-up records what it showed, and nothing else'
);

-- ---------- The pictures of the rows ----------

insert into billing.subscriptions (org_id, plan_key, cycle, method, value_cents, status, provider, first_due, paid_through)
select tests.id('firm_a'), key, 'monthly', 'pix', 10000, 'active', 'fake', current_date, current_date + 30 from billing.plans limit 1;
update billing.subscriptions set updated_at = now() where org_id = tests.id('firm_a');
select is((select count(*)::int from ops.record_versions where org_id = tests.id('firm_a')), 0,
  'a change that changes nothing keeps no picture');
update billing.subscriptions set value_cents = 12000 where org_id = tests.id('firm_a');
select is((select (before ->> 'value_cents')::int from ops.record_versions where org_id = tests.id('firm_a')), 10000,
  'a change of the money keeps how it was');

-- ---------- The modules a firm reads ----------

insert into ref.modules (key, name, state, position, covers)
values ('exemplo_fora', 'Módulo de exemplo', 'available', 99, 'Um módulo inventado, para a prova.');
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'exemplo_fora');
select tests.sign_in(tests.id('person_a'));
select is((select given_at is not null from api.my_modules() where key = 'exemplo_fora'), true,
  'a firm reads since when it has a module');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select given_at is null from api.my_modules() where key = 'exemplo_fora'), true,
  'and the other, that it does not have it');
select tests.sign_out();

select * from finish();
