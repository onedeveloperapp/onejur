-- The contact a court's screen asks, asked of the client (docs/PLANO.md F6; parity TB-081), with two firms: a planned
-- lawsuit going to a system whose screen refuses a claimant with no e-mail and mobile has them asked of the client, one
-- question per person, as OneJur's work; the answer is read by the rule into the person's record where it had nothing,
-- never writing over what it holds and never writing the account again; an answer that says nothing is asked once more,
-- never a third time; nothing crosses firms.
select plan(16);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('case_b', (api.open_case(tests.id('area_a'),
  '{"full_name": "Joana Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('maria', (select person_id from cases.parties where case_id = tests.id('case_a') order by position limit 1));
select tests.keep('joana', (select person_id from cases.parties where case_id = tests.id('case_b') order by position limit 1));
update core.people set email = null, phone = null where id in (tests.id('maria'), tests.id('joana'));

create function pg_temp.lawsuit(p_case uuid) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status)
  values (tests.id('firm_a'), p_case, 'TJSP', 'juizado', 'São Paulo', 'plan', 'planned') returning id into v;
  insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
  select v, tests.id('firm_a'), p.id, 'adult' from cases.parties p where p.case_id = p_case order by p.position limit 1;
  perform private.lawsuit_derive(v);
  return v;
end $$;
select tests.keep('lawsuit_a', pg_temp.lawsuit(tests.id('case_a')));

select results_eq($$ select code, person_id, question from cases.answers where case_id = tests.id('case_a') $$,
  $$ values ('contato_1'::text, tests.id('maria'),
             'Para o tribunal aceitar a ação, precisamos do e-mail e do celular de Maria.'::text) $$,
  'a lawsuit going to the eproc of TJSP has the claimant''s e-mail and mobile asked of the client');
select is((select count(*)::int from ops.work_ledger where kind = 'cases.contact_asked' and case_id = tests.id('case_a')), 1,
  'as OneJur''s work');
select is(private.contact_ask(tests.id('case_a')), 0, 'never again while the question is open');
select tests.keep('answer_a', (select id from cases.answers where case_id = tests.id('case_a')));

select ok(private.answer_given(tests.id('case_a'), tests.id('answer_a'),
  'meu email é maria@exemplo.com e o celular (11) 98765-4321', 'client'), 'the client answers');
select is((select count(*)::int from ops.jobs where kind = 'cases.contact_read' and key = tests.id('answer_a')::text), 1,
  'the answer goes to be read');
select is((select count(*)::int from ops.jobs where kind = 'cases.account_order' and key = tests.id('case_a')::text), 0,
  'and the account is not written again for it');
select is(worker.contact_read_target(tests.id('answer_a')) ->> 'answer',
  'meu email é maria@exemplo.com e o celular (11) 98765-4321', 'the worker reads the answer''s words');
update core.people set phone = '5562911112222' where id = tests.id('maria');
select is(worker.contact_read_save(tests.id('answer_a'), 'Maria@Exemplo.com', '5511987654321', 'contato-v1'), 'read',
  'what the rule read is saved');
select results_eq($$ select email, phone from core.people where id = tests.id('maria') $$,
  $$ values ('maria@exemplo.com'::text, '5562911112222'::text) $$,
  'only where the record had nothing: what it holds stays');
select is(worker.contact_read_save(tests.id('answer_a'), 'outra@exemplo.com', null, 'contato-v1'), 'not_due',
  'an answer is read once');

-- An answer that says nothing.
select tests.keep('lawsuit_b', pg_temp.lawsuit(tests.id('case_b')));
select tests.keep('answer_b1', (select id from cases.answers where case_id = tests.id('case_b')));
select private.answer_given(tests.id('case_b'), tests.id('answer_b1'), 'não sei', 'client');
select is(worker.contact_read_save(tests.id('answer_b1'), null, null, 'contato-v1'), 'nothing', 'nothing read');
select is((select count(*)::int from cases.answers where case_id = tests.id('case_b') and answer is null), 1,
  'so it is asked once more');
select tests.keep('answer_b2', (select id from cases.answers where case_id = tests.id('case_b') and answer is null));
select private.answer_given(tests.id('case_b'), tests.id('answer_b2'), 'depois eu vejo', 'client');
select is(worker.contact_read_save(tests.id('answer_b2'), null, null, 'contato-v1'), 'nothing', 'nothing read again');
select is((select count(*)::int from cases.answers where case_id = tests.id('case_b') and answer is null), 0,
  'and never a third time: the package waits and the firm sees it');
select is(worker.reconcile_contact_read(), 0, 'every answer about a contact was read');

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from cases.answers), 0, 'another firm reads nothing of it');
select tests.sign_out();

select * from finish();
