-- The proofs and documents a lawyer attaches to a lawsuit (the user, 2026-12-17: the petition came ready with its
-- proofs, and each one sent took the petition's place), with two firms: only a sócio or an advogado of the lawsuit's
-- firm attaches, a PDF or a photo, several in their order, named by their words or the file's name; the filing
-- package takes each one kept, after the client's documents, and is checked again when one is kept or taken out;
-- taken out, its file goes, while one the lawsuit has is never taken back; never while the lawsuit is being filed;
-- nothing crosses firms.
select plan(27);

select tests.two_firms();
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
select set_config('tests.fp0', private.lawsuit_fingerprint(tests.id('lawsuit')), true);

-- Who attaches, and what.
select tests.sign_in(tests.id('desk_a'));
select throws_ok(format('select * from api.attachment_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'prova.pdf',
  'application/pdf'), '42501', 'not_allowed', 'never by who is not a lawyer');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok(format('select * from api.attachment_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'prova.pdf',
  'application/pdf'), 'P0002', 'lawsuit_not_found', 'never to another firm''s lawsuit');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select * from api.attachment_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'prova.doc',
  'application/msword'), '22023', 'type_not_allowed', 'a PDF or a photo only');
select tests.keep('f1', (select file_id from api.attachment_reserve(tests.id('lawsuit'), 'Print da conversa.pdf',
  'application/pdf', 50000)));
select tests.keep('f2', (select file_id from api.attachment_reserve(tests.id('lawsuit'), 'recibo.jpg', 'image/jpeg',
  40000)));
select tests.keep('a1', api.attachment_finish(tests.id('lawsuit'), tests.id('f1'), null));
select tests.keep('a2', api.attachment_finish(tests.id('lawsuit'), tests.id('f2'), 'Recibo do pagamento'));
select is(api.attachment_finish(tests.id('lawsuit'), tests.id('f1'), null), tests.id('a1'), 'said again, the same one');
select tests.sign_out();
select results_eq($$ select label, position, sent_by from lawsuits.attachments where lawsuit_id = tests.id('lawsuit')
                     order by position $$,
  $$ values ('Print da conversa', 1, tests.id('person_a')), ('Recibo do pagamento', 2, tests.id('person_a')) $$,
  'in their order, named by the file or by their words');
select results_eq($$ select purpose, state from docs.files where id = tests.id('f1') $$,
  $$ values ('lawsuit_attachment', 'reserved') $$, 'a file of its own purpose');
select ok(exists (select 1 from ops.jobs where kind = 'docs.file_measure' and key = tests.id('f1')::text),
  'measured once its bytes arrive');
select ok(exists (select 1 from ops.audit_events where action = 'lawsuits.attachment_added'
                  and entity_id = tests.id('lawsuit')::text), 'on the record');
select ok(exists (select 1 from ops.entity_events where kind = 'case.attachment_added'
                  and entity_id = tests.id('case_a')::text), 'and on the case''s timeline');
select is(private.lawsuit_fingerprint(tests.id('lawsuit')), current_setting('tests.fp0'),
  'a file not kept yet changes nothing of the package');

-- Kept, the package takes it.
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'projudi', 'built', current_setting('tests.fp0'),
        now(), 'protocolo-segura-v2')
returning tests.keep('package', id);
delete from ops.jobs where kind = 'filing.package_check';
select is(worker.file_measured(tests.id('f1'), repeat('a', 64), 50000, 'application/pdf', 4), 'stored', 'kept');
select ok(exists (select 1 from ops.jobs where kind = 'filing.package_check' and key = tests.id('package')::text),
  'the package is checked again');
select isnt(private.lawsuit_fingerprint(tests.id('lawsuit')), current_setting('tests.fp0'),
  'and the lawsuit is no longer what it was built for');
update filing.packages set status = 'building' where id = tests.id('package');
select results_eq($$ select s ->> 'kind', s ->> 'label', (s ->> 'pages')::int
                     from jsonb_array_elements(worker.package_build_target(tests.id('package')) -> 'sources') s
                     where s ->> 'key' like 'attachment:%' $$,
  $$ values ('evidence', 'Print da conversa', 4) $$, 'the package takes the one kept, as a proof, with its words');
update filing.packages set status = 'built' where id = tests.id('package');

select tests.sign_in(tests.id('person_a'));
select results_eq($$ select a ->> 'label', a ->> 'state'
                     from jsonb_array_elements(api.case_pieces(tests.id('case_a')) #> '{unstarted,0,attachments}') a $$,
  $$ values ('Print da conversa', 'stored'), ('Recibo do pagamento', 'reserved') $$,
  'the case reads them, with the state of their file');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.case_pieces(tests.id('case_a')), null, 'another firm reads nothing of them');
select throws_ok(format('select api.attachment_remove(%L)', tests.id('a1')), 'P0002', 'attachment_not_found',
  'nor takes one out');
select tests.sign_out();

-- One the lawsuit has is never taken back.
select is(worker.file_measured(tests.id('f2'), repeat('b', 64), 40000, 'image/jpeg', null, null, 800, 600), 'stored',
  'the photo kept');
update docs.files set take_back_at = now() where id = tests.id('f2');
select is(worker.file_take_back(tests.id('f2')), 'in_use', 'never taken back while the lawsuit has it');

-- Taken out, its file goes and the package is checked again.
delete from ops.jobs where kind = 'filing.package_check';
select tests.sign_in(tests.id('person_a'));
select lives_ok(format('select api.attachment_remove(%L)', tests.id('a1')), 'a lawyer takes one out');
select tests.sign_out();
select is((select count(*)::int from lawsuits.attachments where lawsuit_id = tests.id('lawsuit')), 1, 'it is gone');
select ok(exists (select 1 from ops.jobs where kind = 'filing.package_check' and key = tests.id('package')::text),
  'the package is checked again');
select is(worker.file_take_back(tests.id('f1')), 'taken_back', 'and its file goes');
select ok(exists (select 1 from ops.audit_events where action = 'lawsuits.attachment_removed'
                  and entity_id = tests.id('lawsuit')::text), 'on the record');

-- Never while the lawsuit is being filed.
insert into filing.submissions (org_id, package_id, lawsuit_id, channel, state)
values (tests.id('firm_a'), tests.id('package'), tests.id('lawsuit'), 'extension', 'sending');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select * from api.attachment_reserve(%L, %L, %L, 1000)', tests.id('lawsuit'), 'outra.pdf',
  'application/pdf'), '22023', 'piece_filing', 'no new attachment while it is at the court');
select throws_ok(format('select api.attachment_remove(%L)', tests.id('a2')), '22023', 'piece_filing',
  'nor one taken out');
select is((api.case_pieces(tests.id('case_a')) #>> '{unstarted,0,may_send}')::boolean, false, 'and the case says so');
select tests.sign_out();

select * from finish();
