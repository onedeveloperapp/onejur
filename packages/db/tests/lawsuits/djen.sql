-- The DJEN watched and read by a lawsuit's number (docs/PLANO.md F6; parity TB-015, TB-030, TB-086), with two firms: a
-- DJEN that does not answer for the hours of the setting is told to the firms that read it, and the telling closes when
-- it answers; a lawsuit's history is asked by its lawyer within the monthly ceiling, which OneJur's own asks do not
-- spend; every publication of it is read (D31), what already passed entering resolved and read in the batch lane with
-- nobody asked to triage it; a lost filing takes the number the DJEN gave it; nothing crosses firms.
select plan(21);

select tests.two_firms();
insert into core.bar_registrations (user_id, uf, number) values (tests.id('person_a'), 'GO', '12345')
returning tests.keep('oab', id);
insert into lawsuits.djen_reads (registration_id, org_id) values (tests.id('oab'), tests.id('firm_a'));
delete from ops.djen_probes;

select is(worker.djen_probe_target() ->> 'court' ~ '^TJ', true, 'the watch looks at a state court');
select is(worker.djen_probe_saved('TJGO', current_date - 1, false, 900, null, null, '{}', 'djen_unavailable'), 'failed',
  'a look that found no answer is kept');
select is(worker.djen_probe_saved('TJSP', current_date - 1, false, 900, null, null, '{}', 'djen_unavailable'), 'down',
  'two in the hours of the setting, and the DJEN is down');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.djen_down' and org_id = tests.id('firm_a')), 1,
  'told to the firm that reads it');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.djen_down' and org_id = tests.id('firm_b')), 0,
  'and to no other');
select is(worker.djen_probe_saved('TJRJ', current_date - 1, true, 300, 40, 2, '{"juizado": {"pje": 40}}', null), 'ok',
  'it answers again');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.djen_down'), 0, 'and the telling closes');

insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000018820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('old', id);

select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.djen_history_ask(tests.id('old')) $$, 'the lawyer asks the history');
select throws_ok($$ select api.djen_history_ask(tests.id('old')) $$, '22023', 'history_already', 'once');
select tests.sign_out();
select is(worker.djen_history_saved(tests.id('old'), jsonb_build_array(
  jsonb_build_object('hash', 'hist-old', 'availableOn', (current_date - 60)::text, 'kind', 'Intimação',
                     'text', 'Despacho antigo'),
  jsonb_build_object('hash', 'hist-new', 'availableOn', (current_date - 2)::text, 'kind', 'Intimação',
                     'text', 'Intime-se a parte autora para se manifestar em 15 dias')), null), 2,
  'the history is kept');
select results_eq($$ select hash, read_status, deadline_settled_at is not null from lawsuits.publications
                     where lawsuit_id = tests.id('old') order by hash $$,
  $$ values ('hist-new', 'waiting', false), ('hist-old', 'waiting', true) $$,
  'every one is read, what already passed entering resolved');
select tests.keep('hist_old', (select id from lawsuits.publications where hash = 'hist-old'));
select tests.keep('hist_new', (select id from lawsuits.publications where hash = 'hist-new'));
select results_eq($$ select j.kind from ops.jobs j where j.key in (tests.id('hist_old')::text, tests.id('hist_new')::text)
                     order by j.kind $$,
  $$ values ('lawsuits.history_publication_read'), ('lawsuits.publication_read') $$,
  'what already passed is read in the batch lane, the recent like any publication');
delete from ops.jobs where key = tests.id('hist_old')::text;
select is(worker.reconcile_publication_read(), 0, 'the net of the readings leaves what already passed of a history');
select is(worker.reconcile_history_publication_read(), 1, 'and the net of the batch lane takes it');
select is(worker.publication_read_target(tests.id('hist_old')) ->> 'settled', 'true',
  'its reading knows no deadline nor hearing is read of it');
select is(worker.publication_read_save(tests.id('hist_old'),
  '{"triage": {"categoria": "decisao", "certeza": "media"}}'::jsonb), 'read',
  'a reading not sure of it keeps the reading');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.publication_triage'
           and subject_id = tests.id('hist_old')::text), 0, 'and asks nobody to triage what already passed');

update ref.settings set value = '2'::jsonb where key = 'djen_history_month_cap';
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status, history_state,
  history_asked_at)
values (tests.id('firm_a'), tests.id('case_a'), '00000035820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed',
        'asked', now()),
       (tests.id('firm_a'), tests.id('case_a'), '00000044320998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed',
        'asked', now());
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000052820998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('third', id);
insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), '00000061320998090001', 'TJGO', 'juizado', 'Anápolis', 'import', 'filed')
returning tests.keep('fourth', id);
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.djen_history_ask(tests.id('third')) $$,
  'what OneJur asked by itself does not spend the ceiling of what people ask');
select throws_ok($$ select api.djen_history_ask(tests.id('fourth')) $$, '22023', 'history_cap',
  'what people ask stops at the ceiling');
select tests.sign_out();

insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now())
returning tests.keep('planned', id);
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
values (tests.id('firm_a'), tests.id('planned'), tests.id('case_a'), 'projudi', 'built',
        private.lawsuit_fingerprint(tests.id('planned')), now(), 'protocolo-segura-v1')
returning tests.keep('pkg', id);
insert into filing.submissions (org_id, package_id, lawsuit_id, channel, state, sending_at, ended_at)
values (tests.id('firm_a'), tests.id('pkg'), tests.id('planned'), 'browser', 'unknown', now() - interval '2 hours',
        now() - interval '2 hours')
returning tests.keep('sub', id);
select is(worker.lookup_djen_target(tests.id('sub')) ->> 'court', 'TJGO', 'a lost filing is looked for in the DJEN');
select is(worker.lookup_djen_saved(tests.id('sub'), '00000027720998090001'), 'found',
  'and takes the number found, filed with it');

select * from finish();
