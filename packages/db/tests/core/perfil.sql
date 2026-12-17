-- The firm's profile (docs/PLANO.md F1; parity ID-035), with two firms: OneJur asks the first writing itself once the
-- firm says how it works, and once only; the worker's target and what came of a writing (the rules for everybody
-- refuse a profile, a good one becomes the draft, the site read once, OneJur's work recorded); who manages the firm
-- asks again, approves and writes over it, nobody else; the setup's step and its line; the job's net; and nothing
-- across firms.
select plan(71);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

-- Nothing is written before the firm says how it works.
select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select manages, operation_answered, draft is null, approved is null, writing is null from api.personality_view() $$,
  $$ values (true, false, true, true, true) $$,
  'a new firm has no profile, no writing, and has not said how it works'
);
select is((select profile_state from api.setup_view()), 'waits_operation',
  'the setup says the profile waits for the firm to say how it works');

-- Saving how the firm works asks the first writing, once.
select api.save_operation('{"states": ["GO"], "channels": ["indicacao"], "hours_from": "08:00", "hours_to": "18:00"}'::jsonb,
  '[{"law_area": "consumidor"}]'::jsonb);
select is((select writing ->> 'status' from api.personality_view()), 'waiting',
  'saving how the firm works asks OneJur to write its profile');
select is((select profile_state from api.setup_view()), 'writing', 'and the setup says OneJur writes it');
select tests.sign_out();
select is(
  (select count(*)::int from ops.jobs where kind = 'core.personality' and key = tests.id('firm_a')::text), 1,
  'and enqueues the writing, keyed by the firm'
);
select tests.sign_in(tests.id('person_a'));
select api.save_operation('{"states": ["GO", "SP"], "channels": ["indicacao"]}'::jsonb, '[{"law_area": "consumidor"}]'::jsonb);
select tests.sign_out();
select is(
  (select count(*)::int from ops.jobs where kind = 'core.personality' and key = tests.id('firm_a')::text), 1,
  'saving again asks nothing more'
);

-- While OneJur writes, the step's line waits unseen, even once the setup was answered.
update core.firms set setup_answered_at = now() where id = tests.id('firm_a');
select private.setup_refresh(tests.id('firm_a'));
select is(
  (select shows_from from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_personality'),
  'infinity'::timestamptz, 'the profile''s line waits unseen while OneJur writes'
);
select ok(
  not exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'perfil'),
  'and the step is not done'
);

-- The worker's target: what the firm said, never another firm.
select is(worker.personality_target(tests.id('firm_a')) #>> '{firm,nome}', 'Escritório de Teste A', 'the firm''s name');
select is(worker.personality_target(tests.id('firm_a')) #>> '{firm,areas,0,area}', 'Consumidor', 'its areas');
select is(worker.personality_target(tests.id('firm_a')) #>> '{firm,estados}', '["GO", "SP"]', 'its states');
select ok(worker.personality_target(tests.id('firm_a')) -> 'current' = 'null'::jsonb, 'no profile before it');
select is(worker.personality_target(tests.id('firm_b')), null, 'B owes no writing');

-- The rules for everybody.
select is(private.personality_problem(
  '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas", "fora_do_horario": "Respondemos amanhã"}'::jsonb,
  '[{"situacao": "Primeira", "mensagem": "Bom dia. Como podemos ajudar?"}]'::jsonb), null, 'a profile within the rules passes');
select is(private.personality_problem('{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas", "x": "Olá!"}'::jsonb,
  '[{"m": "a"}]'::jsonb), 'copy_rules', 'an exclamation mark is refused');
select is(private.personality_problem('{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}'::jsonb,
  '[{"m": "Atendemos — sempre"}]'::jsonb), 'copy_rules', 'a dash, in an example too');
select is(private.personality_problem('{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas", "x": "Até logo 🙂"}'::jsonb,
  '[{"m": "a"}]'::jsonb), 'copy_rules', 'an emoji');
select is(private.personality_problem('{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas", "x": "Garantimos a indenização"}'::jsonb,
  '[{"m": "a"}]'::jsonb), 'promise', 'a promise');
select is(private.personality_problem('{"tratamento": "tu", "tom": "proximo", "tamanho": "curtas"}'::jsonb,
  '[{"m": "a"}]'::jsonb), 'shape', 'a treatment outside the list');
select is(private.personality_problem('{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}'::jsonb,
  '[]'::jsonb), 'shape', 'a profile with no example');

select is(private.personality_problem(
  '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas", "evitar": ["Falar em causa ganha"]}'::jsonb,
  '[{"situacao": "a", "mensagem": "b"}]'::jsonb), null, 'what the firm wants avoided may name the promise it forbids');
-- A profile the rules refuse fails the writing with why, and the step's line shows.
select is(worker.personality_done(tests.id('firm_a'), null, true, null,
  '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas", "sobre": "Garantimos a vitória"}'::jsonb,
  '[{"situacao": "a", "mensagem": "b"}]'::jsonb, false), 'promise', 'a profile with a promise is refused');
select is(
  (select status || ':' || code from core.personality_writings where org_id = tests.id('firm_a')), 'failed:promise',
  'the writing failed with why'
);
select ok(
  (select shows_from < 'infinity' from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_personality'),
  'a failed writing shows the line, for the person to ask again'
);
select is(worker.personality_done(tests.id('firm_a'), null, true, null, '{}'::jsonb, '[]'::jsonb, false), 'not_waiting',
  'a writing that does not wait takes nothing');

-- Who manages the firm asks again, with a change and the site.
select tests.sign_in(tests.id('person_a'));
select is(api.ask_personality('  Mais   formal, por favor ', 'exemplo.adv.br'), 'asked', 'the owner asks again');
select results_eq(
  $$ select writing ->> 'status', site_url, site_read from api.personality_view() $$,
  $$ values ('waiting', 'https://exemplo.adv.br', false) $$,
  'the writing waits, and the site is kept to read once'
);
select throws_ok($$ select api.ask_personality('x', null) $$, '22023', 'change_invalid', 'a change of one letter is refused');
select throws_ok($$ select api.ask_personality(null, 'não é site') $$, '22023', 'site_invalid', 'an address that is none');
select tests.sign_out();
select is(worker.personality_target(tests.id('firm_a')) ->> 'change', 'Mais formal, por favor', 'the target carries the words');
select is(worker.personality_target(tests.id('firm_a')) ->> 'site', 'https://exemplo.adv.br', 'and the site, never read');

-- A good profile becomes the draft.
select is(worker.personality_done(tests.id('firm_a'), null, true, null,
  '{"tratamento": "senhor", "tom": "formal", "tamanho": "curtas", "fora_do_horario": "Respondemos no próximo dia útil."}'::jsonb,
  '[{"situacao": "Primeira mensagem", "mensagem": "Bom dia. Em que podemos ajudar o senhor?"}]'::jsonb, true),
  'drafted', 'a profile within the rules is drafted');
select results_eq(
  $$ select version, status, requested_change from core.firm_personalities where org_id = tests.id('firm_a') $$,
  $$ values (1, 'draft', 'Mais formal, por favor') $$,
  'the first version, a draft, with the words that asked for it'
);
select tests.keep('draft_1', (select id from core.firm_personalities where org_id = tests.id('firm_a')));
select is((select count(*)::int from core.personality_writings where org_id = tests.id('firm_a')), 0, 'the writing is gone');
select ok((select site_read_at is not null from core.firm_profile where org_id = tests.id('firm_a')), 'the site counts as read');
select is(
  (select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and kind = 'core.personality_written'), 1,
  'OneJur''s work is recorded'
);
select ok(
  (select shows_from < 'infinity' from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_personality'),
  'the draft waits for the firm: the line shows'
);
select tests.sign_in(tests.id('person_a'));
select is((select profile_state from api.setup_view()), 'draft', 'the setup says a draft waits for approval');
select tests.sign_out();

-- Nobody else approves or asks.
select tests.sign_in(tests.id('person_b'));
select is((select draft is null from api.personality_view()), true, 'B reads nothing of A''s profile');
select throws_ok(
  format('select api.approve_personality(%L)', tests.id('draft_1')),
  'P0002', 'personality_not_found', 'B cannot approve A''s draft'
);
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select ok((select draft is not null and not manages from api.personality_view()), 'a lawyer of A reads the draft');
select throws_ok($$ select api.ask_personality(null, null) $$, '42501', 'not_allowed', 'and cannot ask');
select throws_ok(
  format('select api.approve_personality(%L)', tests.id('draft_1')),
  '42501', 'not_allowed', 'nor approve'
);

-- The owner approves.
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.approve_personality(tests.id('draft_1')), 'approved',
  'the owner approves the draft');
select tests.sign_out();
select results_eq(
  $$ select status, approved_by from core.firm_personalities where org_id = tests.id('firm_a') $$,
  $$ values ('approved', tests.id('person_a')) $$,
  'the profile is the firm''s, and says who approved it'
);
select is(
  (select count(*)::int from ops.attention where org_id = tests.id('firm_a') and kind = 'core.setup_personality'), 0,
  'the line is gone'
);
select ok(exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'perfil'), 'the step is done');
select tests.sign_in(tests.id('person_a'));
select is((select profile_state from api.setup_view()), 'approved', 'and the setup says the profile is approved');
select tests.sign_out();

-- A change asked and written again: the step stays done while the new draft waits, and approving it supersedes.
select tests.sign_in(tests.id('person_a'));
select api.ask_personality(null, 'outro.adv.br');
select is((select site_url from api.personality_view()), 'https://exemplo.adv.br', 'a site read once is kept');
select throws_ok(
  format('select api.approve_personality(%L)', tests.id('draft_1')),
  'P0002', 'personality_not_found', 'an approved version is not approved again'
);
select tests.sign_out();
select worker.personality_done(tests.id('firm_a'), null, true, null,
  '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}'::jsonb, '[{"situacao": "a", "mensagem": "b"}]'::jsonb, false);
select ok(exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'perfil'),
  'the step stays done while a new draft waits');
select tests.keep('draft_2', (select id from core.firm_personalities where org_id = tests.id('firm_a') and version = 2));
select tests.sign_in(tests.id('person_a'));
select api.approve_personality(tests.id('draft_2'));
select tests.sign_out();
select results_eq(
  $$ select version, status from core.firm_personalities where org_id = tests.id('firm_a') order by version $$,
  $$ values (1, 'superseded'), (2, 'approved') $$,
  'the new version is the firm''s, the first kept'
);
select is(
  (select count(*)::int from ops.audit_events where org_id = tests.id('firm_a') and action = 'core.personality_approved'),
  2, 'each approval is on the record'
);

-- Who manages the firm writes over the profile in force: the firm's at once, a new version, OneJur's examples kept.
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(
  format($$ select api.save_personality(%L, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}') $$,
    tests.id('draft_2')),
  '42501', 'not_allowed', 'a lawyer does not write over the profile'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(
  format($$ select api.save_personality(%L, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}') $$,
    tests.id('draft_2')),
  'P0002', 'personality_not_found', 'nor B over A''s'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok(
  format($$ select api.save_personality(%L, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas",
    "fora_do_horario": "Garantimos a indenização."}') $$, tests.id('draft_2')),
  '22023', 'personality_promise', 'a text that promises is refused'
);
select throws_ok(
  format($$ select api.save_personality(%L, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas",
    "fora_do_horario": "Até amanhã!"}') $$, tests.id('draft_2')),
  '22023', 'personality_copy_rules', 'and so is an exclamation mark'
);
select is(
  api.save_personality(tests.id('draft_2'), '{"tratamento": "senhor", "tom": "formal", "tamanho": "explicadas",
    "fora_do_horario": "Respondemos no próximo dia útil.", "evitar": ["Falar em causa ganha"]}'),
  'saved', 'the owner writes over the profile in force'
);
select tests.sign_out();
select results_eq(
  $$ select version, status from core.firm_personalities where org_id = tests.id('firm_a') order by version $$,
  $$ values (1, 'superseded'), (2, 'superseded'), (3, 'approved') $$,
  'what the person wrote is a new version, in force, the one before kept'
);
select tests.keep('edited_3', (select id from core.firm_personalities where org_id = tests.id('firm_a') and version = 3));
select is(
  (select (profile ->> 'tom') || ':' || (approved_by = tests.id('person_a'))::text
   from core.firm_personalities where id = tests.id('edited_3')),
  'formal:true', 'with what the person wrote, and who'
);
select is(
  (select examples from core.firm_personalities where id = tests.id('edited_3')),
  (select examples from core.firm_personalities where id = tests.id('draft_2')),
  'the examples are the ones OneJur wrote'
);
select is(
  (select count(*)::int from ops.audit_events where org_id = tests.id('firm_a') and action = 'core.personality_edited'),
  1, 'on the record'
);
select ok(exists (select 1 from core.firm_setup where org_id = tests.id('firm_a') and step = 'perfil'),
  'and the step stays done');

-- Never while OneJur writes again; a draft written over is the firm's at once, and the draft is kept, superseded.
select tests.sign_in(tests.id('person_a'));
select api.ask_personality(null, null);
select throws_ok(
  format($$ select api.save_personality(%L, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}') $$,
    tests.id('edited_3')),
  '55000', 'personality_writing', 'nothing is written over while OneJur writes again'
);
select tests.sign_out();
select worker.personality_done(tests.id('firm_a'), null, true, null,
  '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}'::jsonb, '[{"situacao": "a", "mensagem": "b"}]'::jsonb, false);
select tests.keep('draft_4', (select id from core.firm_personalities where org_id = tests.id('firm_a') and status = 'draft'));
select tests.sign_in(tests.id('person_a'));
select is(api.save_personality(tests.id('draft_4'), '{"tratamento": "voce", "tom": "formal", "tamanho": "curtas"}'),
  'saved', 'a draft written over is the firm''s at once');
select tests.sign_out();
select results_eq(
  $$ select version, status from core.firm_personalities where org_id = tests.id('firm_a') and version >= 3 order by version $$,
  $$ values (3, 'superseded'), (4, 'superseded'), (5, 'approved') $$,
  'the draft and the profile before it are kept, superseded'
);

-- Never in a support visit.
select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.ask_personality(null, null) $$, '42501', 'in_visit', 'a visit cannot ask a writing');
select throws_ok(
  format($$ select api.save_personality(%L, '{"tratamento": "voce", "tom": "proximo", "tamanho": "curtas"}') $$,
    tests.id('draft_4')),
  '42501', 'in_visit', 'nor write over the profile'
);
select set_config('app.visit', 'off', true);
select tests.sign_out();

-- The job's net.
delete from ops.jobs where kind = 'core.personality';
insert into core.personality_writings (org_id) values (tests.id('firm_b'));
select is(worker.reconcile_personality(), 1, 'the net enqueues the writing that waits with no job');
delete from ops.jobs where kind = 'core.personality';
update core.personality_writings set asked_at = now() - interval '2 hours' where org_id = tests.id('firm_b');
select is(worker.reconcile_personality(), 0, 'one that waited an hour with no job is not enqueued');
select is(
  (select status || ':' || code from core.personality_writings where org_id = tests.id('firm_b')), 'failed:lost',
  'it fails as lost, and the step offers to ask again'
);

select * from finish();
