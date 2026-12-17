-- The piece OneJur writes for a planned lawsuit (docs/PLANO.md F5; parity IA-032 to IA-039), with two firms: due once
-- the plan is confirmed, the opposing party named and the account in order; the worker reads the firm's default
-- petition, the library and the facts, never another firm's; a version that passes the gate is approved by OneJur where
-- the firm lets it and its issue asked; one the gate holds waits for a lawyer; a lawyer approves once, on the version
-- and hash they read, never a blocked one; asks a new version; writes one by hand; an issue that lacks a fact waits;
-- with no model of that use the piece fails saying why; nothing crosses firms.
select plan(43);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('party_a', (select id from cases.parties where case_id = tests.id('case_a')));
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(),
        'Empresa Exemplo Ltda.')
returning tests.keep('lawsuit', id);
insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('party_a'), 'adult');

select is((select count(*)::int from private.piece_due(tests.id('case_a'))), 0, 'not before the account is in order');
insert into cases.account_order (case_id, org_id, state, chronology, opponent)
values (tests.id('case_a'), tests.id('firm_a'), 'ready', '1. Maria pagou uma conta cobrada duas vezes.',
        '{"nome": "Empresa Exemplo Ltda.", "tipo": "empresa"}');
select is((select count(*)::int from private.piece_due(tests.id('case_a'))), 1, 'then due');
select tests.keep('piece', private.piece_start(tests.id('lawsuit'), null));
select is(private.piece_start(tests.id('lawsuit'), null), tests.id('piece'), 'once per lawsuit');
select ok(exists (select 1 from ops.jobs where kind = 'lawsuits.piece_write' and key = tests.id('piece')::text),
  'the writing is asked');

select is(worker.piece_target(tests.id('piece')) -> 'model', 'null'::jsonb, 'no model of that use yet');
insert into docs.models (org_id, name, document, body, is_default)
values (tests.id('firm_b'), 'Inicial de outro', 'peticao', '[[JUIZO]] Outro escritório, outro texto.', true);
select is(worker.piece_target(tests.id('piece')) -> 'model', 'null'::jsonb, 'never another firm''s');
select is(worker.piece_written(tests.id('piece'), null, null, null, null, null, null, 'no_model'), 'failed',
  'with no model the piece fails saying why');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.piece_review'
           and subject_id = tests.id('piece')::text), 1, 'and waits for a lawyer');

insert into docs.models (org_id, name, document, body, is_default, area_id)
values (tests.id('firm_a'), 'Inicial do consumidor', 'peticao', '[[JUIZO]] [[PARTES]] contra [[RE]]. Os fatos.', true,
        tests.id('area_a'));
select tests.sign_in(tests.id('person_a'));
select api.piece_revise(tests.id('piece'), null);
select tests.sign_out();
select results_eq($$ select t #>> '{model,ref}' like 'escritorio-%', t #>> '{facts,parte_contraria}',
                            jsonb_array_length(t -> 'names') from worker.piece_target(tests.id('piece')) t $$,
  $$ values (true, 'Empresa Exemplo Ltda.', 1) $$, 'asked again: the firm''s petition of the area, the facts, the names');

select is(worker.piece_written(tests.id('piece'), 'escritorio-x', 'Texto com [COMPLETAR: o valor] para conferir.',
  '["Confira o valor."]', '{"blockers": ["to_complete"]}', repeat('a', 64), null, null), 'review',
  'a version the gate holds waits for a lawyer');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.piece_approve(%L, 1, %L)', tests.id('piece'), repeat('a', 64)), '22023',
  'piece_blocked', 'never a blocked version');
select throws_ok(format('select api.piece_save(%L, %L, %L, %L, 0)', tests.id('piece'), 'Texto de outra versão.',
  '{"blockers": []}', repeat('c', 64)), '22023', 'piece_version_changed',
  'a version begun from one older than the latest is never written over it');
select is(api.piece_save(tests.id('piece'), 'Texto conferido pelo advogado, sem nada a completar.',
  '{"blockers": []}', repeat('b', 64), 1), 2, 'a lawyer writes a version by hand');
select throws_ok(format('select api.piece_approve(%L, 2, %L)', tests.id('piece'), repeat('a', 64)), '22023',
  'piece_version_changed', 'approved only on the hash they read');
select api.piece_approve(tests.id('piece'), 2, repeat('b', 64));
select results_eq($$ select status, approved_version, approved_by, approved_alone from lawsuits.pieces
                     where id = tests.id('piece') $$,
  $$ values ('approved', 2, tests.id('person_a'), false) $$, 'approved once, by them, on that version');
select throws_ok(format('select api.piece_approve(%L, 2, %L)', tests.id('piece'), repeat('b', 64)), '22023',
  'piece_not_in_review', 'once');
select tests.sign_out();
select ok(exists (select 1 from ops.jobs where kind = 'lawsuits.piece_issue' and key = tests.id('piece')::text),
  'its issue is asked');

select is(worker.piece_issued(tests.id('piece'), null, array['claimant_address']), 'missing',
  'an issue that lacks a fact of the lawsuit waits');
select is((select issue_missing from lawsuits.pieces where id = tests.id('piece')), array['claimant_address'],
  'saying what');

-- OneJur approves alone a version the gate passes, where the firm lets it.
select tests.sign_in(tests.id('person_a'));
select api.piece_revise(tests.id('piece'), 'Acrescente o pedido de danos morais.');
select tests.sign_out();
select is(worker.piece_written(tests.id('piece'), 'escritorio-x', 'Texto que passa no portão, inteiro e conferido.',
  '[]', '{"blockers": []}', repeat('c', 64), null, null), 'review',
  'a version the gate passes waits for the client to check its facts');
select results_eq($$ select status, version from lawsuits.piece_facts where piece_id = tests.id('piece') $$,
  $$ values ('writing', 3) $$, 'the facts of that version are asked of OneJur');
select is(worker.piece_facts_written(tests.id('piece'), 3, 'Você pagou a mesma conta duas vezes e pediu a devolução.',
  null, null), 'ready', 'written for the client');
select is((select count(*)::int from private.notice_candidates(tests.id('case_a')) where kind = 'notice.piece_facts'), 1,
  'and the client is told');
update lawsuits.piece_facts set status = 'confirmed', answered_at = now() where piece_id = tests.id('piece');
select is(private.piece_auto_approve(tests.id('piece')), true, 'confirmed by the client, OneJur approves it');
select results_eq($$ select approved_alone, approved_version, (select note from lawsuits.piece_versions v
                     where v.piece_id = p.id and v.number = p.version) from lawsuits.pieces p where id = tests.id('piece') $$,
  $$ values (true, 3, 'Acrescente o pedido de danos morais.') $$, 'on that version, with the lawyer''s request kept');

select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.case_pieces(tests.id('case_a')) -> 'pieces'), 1, 'the case reads its piece');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.case_pieces(tests.id('case_a')), null, 'another firm reads nothing of it');
select tests.sign_out();

-- The firm's pieces most like a piece, in its other cases (IA-035): by the signature kept in each version's reading.
insert into cases.cases (org_id, number, origin, opened_by) values (tests.id('firm_a'), 99, 'hand', tests.id('person_a'))
returning tests.keep('case_2', id);
insert into lawsuits.lawsuits (org_id, case_id, court, origin, status)
values (tests.id('firm_a'), tests.id('case_2'), 'TJGO', 'plan', 'planned') returning tests.keep('lawsuit_2', id);
insert into lawsuits.pieces (org_id, case_id, lawsuit_id, status, version)
values (tests.id('firm_a'), tests.id('case_2'), tests.id('lawsuit_2'), 'review', 1) returning tests.keep('piece_2', id);
insert into lawsuits.piece_versions (piece_id, org_id, number, body, author, reading, hash)
values (tests.id('piece_2'), tests.id('firm_a'), 1, 'Outro texto.', 'onejur',
  jsonb_build_object('blockers', '[]'::jsonb, 'signature', (select jsonb_agg(case when g <= 100 then g else -g end)
                                                            from generate_series(1, 128) g)), repeat('d', 64));
update lawsuits.piece_versions set reading = reading || jsonb_build_object('signature',
  (select jsonb_agg(g) from generate_series(1, 128) g))
where piece_id = tests.id('piece') and number = (select version from lawsuits.pieces where id = tests.id('piece'));
select tests.sign_in(tests.id('person_a'));
select results_eq(format($$ select (a ->> 'case_number')::int, (a ->> 'percent')::int
                            from jsonb_array_elements(api.piece_alike(%L)) a $$, tests.id('piece')),
  $$ values (99, 78) $$, 'the firm''s piece of another case, 78 per cent alike');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.piece_alike(tests.id('piece')), '[]'::jsonb, 'never another firm''s');
select tests.sign_out();

-- A lawyer takes on the sources the library does not answer for, for the version they read (IA-041).
update lawsuits.pieces set status = 'review', approved_version = null, approved_hash = null, approved_at = null,
  approved_by = null, approved_alone = false where id = tests.id('piece_2');
update lawsuits.piece_versions set reading = jsonb_build_object('blockers', '["uncovered_citations"]'::jsonb,
  'citations', '[{"key": "lei::10406#927", "label": "art. 927 da Lei nº 10.406", "covered": false, "gap": null}]'::jsonb)
where piece_id = tests.id('piece_2');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.piece_assume(%L, 1, %L, array[%L])', tests.id('piece_2'), repeat('d', 64),
  'lei::8078#14'), '22023', 'piece_sources_changed', 'only the very sources the version names');
select api.piece_assume(tests.id('piece_2'), 1, repeat('d', 64), array['lei::10406#927']);
select results_eq($$ select reading -> 'blockers', assumed ->> 'by' from lawsuits.piece_versions
                     where piece_id = tests.id('piece_2') $$,
  $$ values ('[]'::jsonb, tests.id('person_a')::text) $$, 'taken on by them: the gate lets the version through');
select lives_ok(format('select api.piece_approve(%L, 1, %L)', tests.id('piece_2'), repeat('d', 64)),
  'and it may be approved');
select tests.sign_out();
select is((select count(*)::int from ops.audit_events where action = 'lawsuits.piece_sources_assumed'), 1,
  'on the record');

-- The ways out (IA-046): an approval whose PDF did not go out is reopened; a piece is given up saying why and asked again.
select tests.sign_in(tests.id('person_a'));
select api.piece_reopen(tests.id('piece_2'));
select results_eq($$ select status, approved_version from lawsuits.pieces where id = tests.id('piece_2') $$,
  $$ values ('review', null::int) $$, 'an approval not issued is reopened, waiting for review again');
select throws_ok(format('select api.piece_discard(%L, %L)', tests.id('piece_2'), 'x'), '22023', 'discard_reason',
  'giving up says why');
select api.piece_discard(tests.id('piece_2'), 'O cliente desistiu da ação.');
select results_eq($$ select status, discarded_by, (select count(*)::int from lawsuits.piece_versions v
                                                   where v.piece_id = p.id) from lawsuits.pieces p
                     where id = tests.id('piece_2') $$,
  $$ values ('discarded', tests.id('person_a'), 1) $$, 'given up by them, its versions kept');
select api.piece_revise(tests.id('piece_2'), null);
select results_eq($$ select status, discarded_reason from lawsuits.pieces where id = tests.id('piece_2') $$,
  $$ values ('writing', null::text) $$, 'and written again when asked');
select tests.sign_out();
select throws_ok(format($$ select api.piece_reopen(%L) $$, tests.id('piece')), '42501', 'no_firm',
  'nobody outside the firm reopens');

-- OneJur asks the client what the petition lacks, and writes it again when the account changes (IA-042, IA-043).
insert into cases.accounts (org_id, case_id, source, kind, text, state)
values (tests.id('firm_a'), tests.id('case_a'), 'firm', 'text', 'O que aconteceu.', 'sending');
insert into lawsuits.pieces (org_id, case_id, lawsuit_id, kind, status)
values (tests.id('firm_a'), tests.id('case_a'), tests.id('lawsuit'), 'replica', 'writing') returning tests.keep('piece_3', id);
select is(worker.piece_written(tests.id('piece_3'), 'escritorio-x', 'Texto com [COMPLETAR: o valor pago] e mais.',
  '[]', '{"blockers": ["to_complete"], "gaps": [{"mark": "[COMPLETAR: o valor pago]", "label": "o valor pago", "times": 1}]}',
  repeat('e', 64), null, null), 'review', 'a version with something to complete waits');
select results_eq($$ select code, question from cases.answers where case_id = tests.id('case_a') and code like 'peca%' $$,
  $$ values ('peca_1', 'Para a sua ação, falta saber: o valor pago.') $$, 'what it lacks is asked of the client');
select is(private.piece_ask_client(tests.id('piece_3')), 0, 'once per version');
update cases.answers set answer = 'R$ 350,00', answered_by = 'client', answered_at = now(), channel = 'link'
where case_id = tests.id('case_a') and code = 'peca_1';
update cases.account_order set state = 'ready', state_since = now() + interval '1 minute' where case_id = tests.id('case_a');
select is(private.piece_redo(tests.id('case_a')), 1, 'the account changed: the piece is written again');
select is(private.piece_redo(tests.id('case_a')), 0, 'once per change');

