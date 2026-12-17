-- A petition a lawyer sends ready (the user, 2026-12-17: a case so specific that no model fits), with two firms: only a
-- sócio or an advogado of the lawsuit's firm reserves it, a PDF or a Word document within its size, never while the
-- lawsuit is being filed; once the bytes arrive the piece is that petition, receiving, and what OneJur asked the client
-- about its own text goes; the worker makes it the issued PDF or fails it saying why; asked again, OneJur writes it;
-- the reconciler asks again for what was dropped and gives up on what never came; nothing crosses firms.
select plan(38);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');
select tests.keep('desk_a', tests.person('atendimento.a'));
select tests.member(tests.id('firm_a'), tests.id('desk_a'), 'atendimento');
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
insert into cases.account_order (case_id, org_id, state, chronology, opponent)
values (tests.id('case_a'), tests.id('firm_a'), 'ready', '1. Maria pagou uma conta cobrada duas vezes.',
        '{"nome": "Empresa Exemplo Ltda.", "tipo": "empresa"}');
select tests.keep('piece', private.piece_start(tests.id('lawsuit'), null));
select worker.piece_written(tests.id('piece'), null, null, null, null, null, null, 'no_model');
insert into cases.answers (org_id, case_id, round, code, question) values
  (tests.id('firm_a'), tests.id('case_a'), 1, 'peca_1', 'Qual foi o valor pago?');
insert into cases.answers (org_id, case_id, round, code, question, answer, answered_by, answered_at, channel) values
  (tests.id('firm_a'), tests.id('case_a'), 1, 'peca_2', 'Em que dia foi a cobrança?', 'No dia 3.', 'client', now(),
   'link');

-- Who may send it, and what.
select tests.sign_in(tests.id('desk_a'));
select throws_ok(format('select * from api.piece_send_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'inicial.pdf',
  'application/pdf'), '42501', 'not_allowed', 'never by who is not a lawyer');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select * from api.piece_send_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'inicial.pdf',
  'application/pdf'), 'P0002', 'lawsuit_not_found', 'never to another firm''s lawsuit');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select * from api.piece_send_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'inicial.png',
  'image/png'), '22023', 'type_not_allowed', 'a PDF or a Word document only');
select throws_ok(format('select * from api.piece_send_reserve(%L, %L, %L, 40000000)', tests.id('lawsuit'),
  'inicial.pdf', 'application/pdf'), '22023', 'too_large', 'within its size');
select tests.keep('file', (select file_id from api.piece_send_reserve(tests.id('lawsuit'), 'Inicial do caso.pdf',
  'application/pdf', 120000)));
select tests.sign_out();
select results_eq($$ select purpose, state, uploaded_by, path like 'org/%/petition_source/%' from docs.files
                     where id = tests.id('file') $$,
  $$ values ('petition_source', 'reserved', tests.id('person_a'), true) $$, 'reserved for the lawsuit, by them');
select results_eq($$ select status, failure from lawsuits.pieces where id = tests.id('piece') $$,
  $$ values ('failed', 'no_model') $$, 'nothing of the piece changes before the bytes arrive');

-- The bytes arrived.
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.piece_send_finish(%L, %L)', tests.id('lawsuit'), tests.id('file')), 'P0002',
  'file_not_found', 'only by who reserved it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.piece_send_finish(tests.id('lawsuit'), tests.id('file')), 'receiving', 'the piece is that petition');
select is(api.piece_send_finish(tests.id('lawsuit'), tests.id('file')), 'receiving', 'said again, nothing changes');
select tests.sign_out();
select results_eq($$ select status, failure, source_file_id, sent_by, sent_at is not null from lawsuits.pieces
                     where id = tests.id('piece') $$,
  $$ values ('receiving', null::text, tests.id('file'), tests.id('person_a'), true) $$, 'sent by them, its file kept');
select is((select count(*)::int from ops.attention where kind = 'lawsuits.piece_review'
           and subject_id = tests.id('piece')::text), 0, 'no longer waits for a lawyer');
select is((select array_agg(code order by code) from cases.answers where case_id = tests.id('case_a')
           and code like 'peca\_%'), array['peca_2'], 'what OneJur asked the client of its text, unanswered, goes');
select ok(exists (select 1 from ops.jobs where kind = 'docs.file_measure' and key = tests.id('file')::text),
  'the file is measured');
select ok(exists (select 1 from ops.jobs where kind = 'lawsuits.piece_receive' and key = tests.id('piece')::text),
  'and made the petition''s PDF');
select ok(exists (select 1 from ops.audit_events where action = 'lawsuits.piece_sent'
                  and entity_id = tests.id('piece')::text and actor_id = tests.id('person_a')), 'on the record');
select ok(exists (select 1 from ops.entity_events where kind = 'case.piece_sent'
                  and entity_id = tests.id('case_a')::text), 'and on the case''s timeline');
select is(worker.case_facts(tests.id('case_a')) #>> '{facts,lawsuit,piece}', 'approved',
  'the case says the petition is being issued');

-- The worker makes it the issued PDF.
select results_eq($$ select t ->> 'file_state', t ->> 'mime', (t ->> 'max_bytes')::bigint > 0
                     from worker.piece_receive_target(tests.id('piece')) t $$,
  $$ values ('reserved', 'application/pdf', true) $$, 'the worker finds the file, still to measure');
select is(worker.file_measured(tests.id('file'), repeat('a', 64), 120000, 'application/pdf', 3), 'stored',
  'measured');
select tests.keep('issued', (select file_id from worker.piece_reserve(tests.id('piece'), 118000)));
select is(worker.file_measured(tests.id('issued'), repeat('b', 64), 118000, 'application/pdf', 3), 'stored',
  'its PDF kept');
select is(worker.piece_received(tests.id('piece'), gen_random_uuid(), tests.id('issued'), null), 'nothing',
  'never for a file the piece no longer has');
select is(worker.piece_received(tests.id('piece'), tests.id('file'), tests.id('issued'), null), 'issued', 'issued');
select results_eq($$ select status, file_id, issued_at is not null from lawsuits.pieces where id = tests.id('piece') $$,
  $$ values ('issued', tests.id('issued'), true) $$, 'the filing package takes it as OneJur''s own');
select ok(exists (select 1 from filing.packages where lawsuit_id = tests.id('lawsuit')),
  'and its package is started, where the firm lets OneJur ask it');
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select p ->> 'sent_by', (p ->> 'may_send')::boolean, p ->> 'sent_at' is not null
                     from jsonb_array_elements(api.case_pieces(tests.id('case_a')) -> 'pieces') p $$,
  $$ values ('Pessoa A', true, true) $$, 'the case says who sent it, and that another may follow');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.case_pieces(tests.id('case_a')), null, 'another firm reads nothing of it');
select throws_ok(format('select api.piece_send_finish(%L, %L)', tests.id('lawsuit'), tests.id('file')), 'P0002',
  'lawsuit_not_found', 'nor sends it');
select tests.sign_out();

-- Another file, in Word, that does not serve.
select tests.sign_in(tests.id('lawyer_a'));
select tests.keep('docx', (select file_id from api.piece_send_reserve(tests.id('lawsuit'), 'Inicial.docx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 50000)));
select is(api.piece_send_finish(tests.id('lawsuit'), tests.id('docx')), 'receiving', 'another file replaces it');
select tests.sign_out();
select results_eq($$ select status, file_id, issued_at, sent_by from lawsuits.pieces where id = tests.id('piece') $$,
  $$ values ('receiving', null::uuid, null::timestamptz, tests.id('lawyer_a')) $$, 'the old PDF no longer the petition');
select is(worker.piece_received(tests.id('piece'), tests.id('file'), null, 'sent_unconverted'), 'nothing',
  'the first file''s answer, late, changes nothing');
select is(worker.piece_received(tests.id('piece'), tests.id('docx'), null, 'sent_unconverted'), 'failed',
  'a Word that does not convert');
select results_eq($$ select status, failure, (select count(*)::int from ops.attention where kind = 'lawsuits.piece_review'
                     and subject_id = tests.id('piece')::text) from lawsuits.pieces where id = tests.id('piece') $$,
  $$ values ('failed', 'sent_unconverted', 1) $$, 'waits for a lawyer, saying why');

-- Never while the lawsuit is being filed.
select tests.sign_in(tests.id('person_a'));
select tests.keep('late', (select file_id from api.piece_send_reserve(tests.id('lawsuit'), 'Inicial final.pdf',
  'application/pdf', 1000)));
select tests.sign_out();
select tests.keep('package', (select id from filing.packages where lawsuit_id = tests.id('lawsuit')));
insert into filing.submissions (org_id, package_id, lawsuit_id, channel, state)
values (tests.id('firm_a'), tests.id('package'), tests.id('lawsuit'), 'extension', 'sending')
returning tests.keep('submission', id);
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select * from api.piece_send_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'outra.pdf',
  'application/pdf'), '22023', 'piece_filing', 'no new file while it is at the court');
select throws_ok(format('select api.piece_send_finish(%L, %L)', tests.id('lawsuit'), tests.id('late')), '22023',
  'piece_filing', 'nor one reserved before');
select is((api.case_pieces(tests.id('case_a')) #>> '{pieces,0,may_send}')::boolean, false, 'and the case says so');
select tests.sign_out();
delete from filing.submissions where id = tests.id('submission');

-- Asked again, OneJur writes it.
select tests.sign_in(tests.id('person_a'));
select api.piece_revise(tests.id('piece'), null);
select tests.sign_out();
select results_eq($$ select status, source_file_id, sent_by, sent_at from lawsuits.pieces where id = tests.id('piece') $$,
  $$ values ('writing', null::uuid, null::uuid, null::timestamptz) $$, 'no longer the lawyer''s file');

-- The reconciler: a petition receiving with no job is asked again; one that never came, after a day, waits for a lawyer.
update lawsuits.pieces set status = 'receiving', source_file_id = tests.id('late'), sent_by = tests.id('person_a'),
  sent_at = now() where id = tests.id('piece');
delete from ops.jobs where kind in ('lawsuits.piece_receive', 'lawsuits.piece_write');
select worker.reconcile_piece();
select ok(exists (select 1 from ops.jobs where kind = 'lawsuits.piece_receive' and key = tests.id('piece')::text),
  'a dropped job is asked again');
delete from ops.jobs where kind = 'lawsuits.piece_receive';
update lawsuits.pieces set updated_at = now() - interval '2 days' where id = tests.id('piece');
select worker.reconcile_piece();
select results_eq($$ select status, failure from lawsuits.pieces where id = tests.id('piece') $$,
  $$ values ('failed', 'sent_unreadable') $$, 'one that never came waits for a lawyer');

select * from finish();
