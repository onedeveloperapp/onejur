-- The views of the list of Pessoas (parity MK-021, MK-A11, CA-093), with two firms: every person, those with a case
-- under way and those with none, those who do not want marketing, a client's state (active, in default, former) and
-- the funnel's stages; each count the size of the list it opens; who is in default counted only once the firm opened
-- its books, and never across firms.
select plan(16);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'),
       (tests.id('firm_b'), 'consumidor', 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

-- Firm A: Ana, a client with a case under way; Bruno, a client whose case ended; Clara, a client with a case under
-- way and a bill past its day; Davi, a contact who does not want marketing; Elisa, a lead.
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_ana', (api.open_case(tests.id('area_a'),
  '{"full_name": "Ana Visao Teste", "cpf": "529.982.247-25"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('case_bruno', (api.open_case(tests.id('area_a'),
  '{"full_name": "Bruno Visao Teste", "cpf": "111.444.777-35"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('case_clara', (api.open_case(tests.id('area_a'),
  '{"full_name": "Clara Visao Teste", "cpf": "123.456.789-09"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "Maria Outra Firma"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

update cases.cases set stage = 'closed', close_reason = 'Encerrado para o teste das visões.'
where id = tests.id('case_bruno');
update core.people set overdue_since = current_date - 3
where id = (select person_id from cases.parties where case_id = tests.id('case_clara'));
insert into core.people (org_id, full_name, marketing_off_at, marketing_off_how)
values (tests.id('firm_a'), 'Davi Visao Teste', now(), 'phone');
insert into core.people (org_id, full_name, funnel_stage)
values (tests.id('firm_a'), 'Elisa Visao Teste', 'lead');
-- Firm B's person owes too and does not want marketing: never in firm A's lists or counts.
update core.people set overdue_since = current_date - 3, marketing_off_at = now(), marketing_off_how = 'message'
where org_id = tests.id('firm_b');

create function pg_temp.names(p_view text) returns text[] language sql as $$
  select array_agg(full_name order by full_name) from api.people_list(p_view, null, 1, 25)
$$;
grant execute on function pg_temp.names(text) to authenticated;

-- ---------- Before the books are open ----------

select tests.sign_in(tests.id('person_a'));
select is(pg_temp.names('em-andamento'), array['Ana Visao Teste', 'Clara Visao Teste'],
  'with a case under way: the cases not ended');
select is(pg_temp.names('sem-caso'), array['Bruno Visao Teste', 'Davi Visao Teste', 'Elisa Visao Teste'],
  'with no case under way: the ended one and who never had one');
select is(pg_temp.names('sem-marketing'), array['Davi Visao Teste'], 'who said no to the firm''s marketing');
select is(pg_temp.names('clientes-ativos'), array['Ana Visao Teste', 'Clara Visao Teste'],
  'with the books closed, nobody is in default: Clara is an active client');
select is(pg_temp.names('ex-clientes'), array['Bruno Visao Teste'], 'a client whose cases ended is a former one');
select is(pg_temp.names('inadimplentes'), null::text[], 'and the list of who is in default is empty');
select is((select inadimplentes from api.people_counts()), null::bigint,
  'its count is not given while the books are closed, so the view is not offered');
select is(pg_temp.names('lead'), array['Elisa Visao Teste'], 'a stage of the funnel is still a view');
select results_eq(
  $$ select todos::int, client::int, lead::int, contact::int, em_andamento::int, sem_caso::int, sem_marketing::int,
            clientes_ativos::int, ex_clientes::int from api.people_counts() $$,
  $$ values (5, 3, 1, 1, 2, 3, 1, 2, 1) $$,
  'each count is the size of the list it opens');
select tests.sign_out();

-- ---------- The books open ----------

insert into fin.firm_settings (org_id, opened_on, opened_at, opened_by)
values (tests.id('firm_a'), current_date - 30, now(), tests.id('person_a'));

select tests.sign_in(tests.id('person_a'));
select is(pg_temp.names('inadimplentes'), array['Clara Visao Teste'],
  'once the books are open, who owes a bill past its day is in default');
select is(pg_temp.names('clientes-ativos'), array['Ana Visao Teste'], 'and leaves the active clients');
select is(pg_temp.names('ex-clientes'), array['Bruno Visao Teste'], 'the former client stays where he was');
select results_eq(
  $$ select clientes_ativos::int, inadimplentes::int, ex_clientes::int, client::int from api.people_counts() $$,
  $$ values (1, 1, 1, 3) $$,
  'the three states of a client add up to the clients');
select is((select overdue from api.people_list('inadimplentes', null, 1, 25)), true,
  'the row of the view says Inadimplente, as its chip');
select tests.sign_out();

-- ---------- Never across firms ----------

select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select todos::int, em_andamento::int, sem_marketing::int, inadimplentes::int from api.people_counts() $$,
  $$ values (1, 1, 1, null::int) $$,
  'firm B counts its own person, and firm A''s open books say nothing of firm B''s');
select is(pg_temp.names('sem-marketing'), array['Maria Outra Firma'], 'and lists only its own');
select tests.sign_out();

select * from finish();
