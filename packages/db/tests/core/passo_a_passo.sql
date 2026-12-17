-- The setups (docs/PLANO.md F1; parity ID-027 to ID-029), with two firms: each step done by a fact of the database,
-- never a click; the lines of what waits unseen while the setup is on the screen and shown once it is answered; how
-- the firm works and its areas (a module's only with the module, the plan's limit); who signs; the team; whose setup
-- opens in place of the home; the hourly check; and nothing across firms.
select plan(64);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('clerk_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('clerk_a'), 'atendimento');

-- What a new firm owes, as the triggers stored it.
select results_eq(
  $$ select kind, subject_id from ops.attention
     where org_id = tests.id('firm_a') and kind like 'core.%' and subject_type = 'setup_step' order by kind $$,
  $$ values ('core.setup_area_scripts', 'roteiros'), ('core.setup_channel', 'canais'),
            ('core.setup_filing', 'protocolo'), ('core.setup_office', 'escritorio'),
            ('core.setup_operation', 'operacao'), ('core.setup_personality', 'perfil'),
            ('core.setup_signature', 'assinatura'), ('core.setup_signer', 'assina') $$,
  'A owes who signs, where it is, how it works, how it files, its profile, its scripts, how the client signs and its '
  'WhatsApp; with three people, not its team'
);
select results_eq(
  $$ select kind, for_user from ops.attention
     where org_id = tests.id('firm_a') and subject_type = 'person' order by kind, for_user $$,
  $$ select * from (values ('core.my_bar', tests.id('person_a')), ('core.my_bar', tests.id('lawyer_a')),
       ('core.my_whatsapp', tests.id('person_a')), ('core.my_whatsapp', tests.id('lawyer_a')),
       ('core.my_whatsapp', tests.id('clerk_a'))) v(k, u) order by k, u $$,
  'each person owes their WhatsApp, and the partner and the lawyer their registration; how they file waits for a '
  'court of theirs with a system OneJur files on (settings-setup-5)'
);
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_b') and kind = 'core.setup_team'),
  1, 'B, alone with nobody invited, owes its team'
);
select is((select count(*)::int from core.firm_setup where org_id = tests.id('firm_a')), 1, 'A''s team step is done');
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and shows_from < 'infinity'),
  0, 'while nobody answered a setup, its lines wait unseen'
);

-- The owner reads the setup; it opens in place of the home.
select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select manages, decides, firm_answered_at is null, my_answered_at is null from api.setup_view() $$,
  $$ values (true, true, true, true) $$,
  'the owner manages and decides, and nothing was answered'
);
select is((select done from api.setup_view()) ? 'equipe', true, 'the view says the team step is done');
select is((select count(*)::int from api.my_attention() where kind like 'core.%'), 0, 'the owner''s bell has none of them yet');
select is((select setup from api.my_viewer()), 'firm', 'the firm''s setup opens in place of the home');
select ok(
  (select law_areas @> '[{"key": "consumidor"}]'::jsonb and not law_areas @> '[{"key": "passageiro"}]'::jsonb
   from api.setup_view()),
  'a firm with no module is not offered the area of one'
);

-- How the firm works.
select is(
  api.save_operation(
    '{"states": ["go", "SP", "GO"], "channels": ["indicacao"], "monthly_cases": "ate_100", "hours_from": "08:00",
      "hours_to": "18:00", "saturdays": true, "previous_system": "planilha", "keeps_finance": false}'::jsonb,
    '[{"law_area": "consumidor"}, {"name": "cível"}, {"name": "Direito Agrário"}, {"law_area": "passageiro"}]'::jsonb
  ),
  3, 'the operation is saved with three areas: a known one, one by its name, one of the firm''s own'
);
select tests.sign_out();
select results_eq(
  $$ select law_area, name, source from core.firm_areas where org_id = tests.id('firm_a') and removed_at is null
     order by law_area nulls last $$,
  $$ values ('civel', 'Cível', 'person'), ('consumidor', 'Consumidor', 'person'),
            (null::text, 'Direito Agrário', 'person') $$,
  'Cível is the area OneJur knows; the module''s area was left out'
);
select is(
  (select states from core.firm_operation where org_id = tests.id('firm_a')), array['GO', 'SP'],
  'the states once each, as the bar writes them'
);
select results_eq(
  $$ select for_user from ops.attention where org_id = tests.id('firm_a') and kind = 'core.my_filing' order by for_user $$,
  $$ select * from (values (tests.id('person_a')), (tests.id('lawyer_a'))) v(u) order by u $$,
  'with Goiás and São Paulo said, whose systems OneJur files on, the partner and the lawyer owe how they file'
);
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_operation'),
  0, 'the step of the operation is no longer owed'
);
select tests.sign_in(tests.id('person_a'));
select ok((select done ? 'operacao' from api.setup_view()), 'and is done');
select is(
  api.save_operation('{}'::jsonb, '[{"law_area": "consumidor"}]'::jsonb), 1,
  'saved again, the areas not said are taken out'
);
select tests.sign_out();
select is(
  (select count(*)::int from core.firm_areas where org_id = tests.id('firm_a') and removed_at is not null), 2,
  'keeping their rows'
);
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.save_operation('{}'::jsonb, '[]'::jsonb) $$, '22023', 'no_areas', 'an area at least');
select throws_ok(
  $$ select api.save_operation('{"hours_from": "18:00", "hours_to": "08:00"}'::jsonb, '[{"law_area": "civel"}]') $$,
  '22023', 'operation_invalid', 'the end of the hours after its start'
);
select throws_ok(
  $$ select api.save_operation('{}'::jsonb, '[{"law_area": "astrologia"}]') $$,
  '22023', 'area_unknown', 'an area OneJur does not know by its key'
);
select throws_ok(
  $$ select api.save_operation('{}'::jsonb, '[{"name": "X"}]') $$,
  '22023', 'area_name_invalid', 'a name of two letters at least'
);
select tests.sign_out();
insert into core.firm_entitlements (org_id, plan_key, source, limits)
values (tests.id('firm_a'), 'cortesia', 'founding', '{"areas_max": 2}'::jsonb)
on conflict (org_id) do update set limits = excluded.limits;
select tests.sign_in(tests.id('person_a'));
select throws_ok(
  $$ select api.save_operation('{}'::jsonb, '[{"law_area": "civel"}, {"law_area": "familia"}, {"law_area": "saude"}]') $$,
  '22023', 'areas_limit', 'the plan holds the count'
);
select tests.sign_out();

-- A module given brings its area, which stays whatever the firm says.
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select is(
  (select source from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro' and removed_at is null),
  'module', 'the module brought its area'
);
select tests.sign_in(tests.id('person_a'));
select is(api.save_operation('{}'::jsonb, '[{"law_area": "consumidor"}]'::jsonb), 2, 'the module''s area stays');
select ok((select law_areas @> '[{"key": "passageiro"}]'::jsonb from api.setup_view()), 'and is offered now');
select tests.sign_out();

-- Only who manages the firm says how it works.
select tests.sign_in(tests.id('clerk_a'));
select throws_ok(
  $$ select api.save_operation('{}'::jsonb, '[{"law_area": "civel"}]') $$, '42501', 'not_allowed',
  'a clerk does not'
);
select throws_ok($$ select api.save_team(true, false) $$, '42501', 'not_allowed', 'nor answers the team');
select throws_ok($$ select api.answer_setup() $$, '42501', 'not_allowed', 'nor the firm''s setup');
select results_eq(
  $$ select manages, decides from api.setup_view() $$, $$ values (false, false) $$,
  'the clerk neither manages nor decides'
);
select is((select setup from api.my_viewer()), 'person', 'their own setup opens in place of the home');
select tests.sign_out();

-- Who signs.
select tests.sign_in(tests.id('person_a'));
select throws_ok(
  format('select api.set_signer(%L, true)', tests.id('person_a')), '22023', 'no_registration',
  'a signer has a registration at the bar'
);
select lives_ok($$ select api.add_bar_registration('GO', '12345', 'principal') $$, 'the partner registers');
select is(api.set_signer(tests.id('person_a'), true), 'changed', 'and signs');
select is(api.set_signer(tests.id('person_a'), true), 'unchanged', 'once');
select throws_ok(format('select api.set_signer(%L, true)', tests.id('clerk_a')), '22023', 'not_lawyer', 'never a clerk');
select throws_ok(format('select api.set_signer(%L, true)', tests.id('person_b')), '22023', 'not_member', 'nor someone of B');
select tests.sign_out();
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind in ('core.setup_signer', 'core.my_bar')
     and (kind = 'core.setup_signer' or for_user = tests.id('person_a'))),
  0, 'who signs and the partner''s registration are no longer owed'
);
select ok((select exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'assina')), 'the step is done');
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(
  format('select api.set_signer(%L, false)', tests.id('person_a')), '42501', 'not_allowed',
  'a lawyer who is no partner does not choose who signs'
);
select tests.sign_out();
update core.memberships set firm_function = 'controladoria' where user_id = tests.id('person_a');
select is((select count(*)::int from core.firm_signers where org_id = tests.id('firm_a')), 0, 'who stops being a lawyer stops signing');
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_signer'),
  1, 'and who signs is owed again'
);
update core.memberships set firm_function = 'socio' where user_id = tests.id('person_a');

-- Where the firm is, and the person's WhatsApp.
select tests.sign_in(tests.id('person_a'));
select is(
  api.set_firm_office('74000000', 'Rua Um', '10', null, 'Centro', 'Goiânia', 'GO', null, null, null), 'changed',
  'the owner says where the firm is'
);
select is(api.set_my_whatsapp('(62) 99999-0001'), 'changed', 'and gives their WhatsApp');
select ok((select done ? 'escritorio' from api.setup_view()), 'the office step is done');
select is((select setup from api.my_viewer()), 'firm', 'the firm''s setup still opens: it was never answered');

-- Answered: the home opens, and what is still owed shows.
select is(api.answer_setup(), 'changed', 'the owner answers the firm''s setup');
select is(api.answer_setup(), 'unchanged', 'once');
select is((select setup from api.my_viewer()), null, 'the home opens');
select results_eq(
  $$ select kind from api.my_attention() where kind like 'core.%' order by kind $$,
  $$ values ('core.my_filing'), ('core.setup_channel'), ('core.setup_filing'), ('core.setup_signature'),
            ('core.setup_signer') $$,
  'the owner''s bell shows who signs, how the firm and they file, how the client signs and its WhatsApp, still owed'
);
select ok((select my_answered_at is not null from api.setup_view()), 'their own setup was answered with the firm''s');
select tests.sign_out();
select is(
  (select count(*)::int from ops.audit_events where org_id = tests.id('firm_a')
     and action in ('core.operation_saved', 'core.signer_set', 'core.setup_answered')),
  5, 'on the record: three operations saved, the signer and the answer'
);

-- A person's own setup.
select tests.sign_in(tests.id('lawyer_a'));
select is((select setup from api.my_viewer()), 'person', 'the lawyer''s setup opens in place of the home');
select is(api.answer_my_setup(), 'changed', 'they set it aside');
select results_eq(
  $$ select kind from api.my_attention() where kind like 'core.%' order by kind $$,
  $$ values ('core.my_bar'), ('core.my_whatsapp') $$,
  'and their bell shows their registration and their WhatsApp; how they file waits, the firm''s states said again '
  'with none and no registration of theirs naming a court'
);
select is((select setup from api.my_viewer()), 'person', 'without a WhatsApp, the setup still opens: it is required');
select is(api.set_my_whatsapp('62 99999 0002'), 'changed', 'they give it');
select is((select setup from api.my_viewer()), null, 'the home opens, the registration owed in the bell');
select tests.sign_out();

-- The team, in B; nothing crosses firms.
select tests.sign_in(tests.id('person_b'));
select is(api.save_team(true, false), 'changed', 'B works alone');
select ok((select done ? 'equipe' and not done ? 'operacao' from api.setup_view()), 'its team step is done, not A''s operation');
select is(
  (select count(*)::int from api.my_attention() where kind like 'core.%'), 0,
  'B reads nothing of A''s lines'
);
select tests.sign_out();
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_b') and kind = 'core.setup_team'),
  0, 'the team''s line is gone'
);

-- The hourly check finds the commands' rows right, and puts back one a command missed.
select is(worker.attention_reconcile('core.setup_office'), 0, 'the check finds nothing to correct');
delete from ops.attention where org_id = tests.id('firm_b') and kind = 'core.setup_office';
select is(worker.attention_reconcile('core.setup_office'), 1, 'and opens again the line a command missed');


select * from finish();
