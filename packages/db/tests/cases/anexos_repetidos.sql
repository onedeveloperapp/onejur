-- An attachment that repeats a file the filing package already takes (the review of 2026-12-18: an identity and a
-- proof of address attached again went to the court twice and three times, and a proof sent in the petition's place
-- showed as "Petição inicial"), with two firms: the package leaves out an attachment whose bytes are the petition's
-- (issued or the file it came from), a client's accepted document's or an earlier attachment's, and takes the rest; the
-- case reads what each one repeats, whether its upload lapsed unfinished, the petition's pages and the file it came
-- from; the same bytes in another firm repeat nothing; nothing crosses firms.
select plan(10);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_b'), 'Consumidor', 'person');
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "Joana Souza Teste", "cpf": "52998224725"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.keep('party_a', (select id from cases.parties where case_id = tests.id('case_a')));
select tests.keep('party_b', (select id from cases.parties where case_id = tests.id('case_b')));
insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at, opponent_name)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now(),
        'Empresa Exemplo Ltda.')
returning tests.keep('lawsuit', id);
insert into lawsuits.claimants (lawsuit_id, org_id, party_id, reason)
values (tests.id('lawsuit'), tests.id('firm_a'), tests.id('party_a'), 'adult');

create function pg_temp.stored(p_firm uuid, p_purpose text, p_byte text, p_name text, p_pages int) returns uuid
language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at,
                          finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, p_name,
          'application/pdf', 1000, repeat(p_byte, 64), 'stored', p_pages, now(), now());
  return v;
end $$;

-- The petition sent ready (its file and the file it came from), the client's identity, and the same bytes in firm B.
insert into lawsuits.pieces (org_id, lawsuit_id, case_id, kind, status, version, file_id, source_file_id, sent_by,
                             sent_at, issued_at)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'peticao', 'issued', 1,
        pg_temp.stored(tests.id('firm_a'), 'issued', 'b', 'peticao-caso-1.pdf', 2),
        pg_temp.stored(tests.id('firm_a'), 'petition_source', 'c', '6- Conversas.pdf', 2),
        tests.id('person_a'), now(), now());
insert into docs.case_documents (org_id, case_id, party_id, kind, file_id, source, state, decided_how, decided_at)
values (tests.id('firm_a'), tests.id('case_a'), tests.id('party_a'), 'identity',
        pg_temp.stored(tests.id('firm_a'), 'case_document', 'd', 'cnh.pdf', 1), 'client', 'accepted', 'onejur', now());
insert into docs.case_documents (org_id, case_id, party_id, kind, file_id, source, state, decided_how, decided_at)
values (tests.id('firm_b'), tests.id('case_b'), tests.id('party_b'), 'address_proof',
        pg_temp.stored(tests.id('firm_b'), 'case_document', 'e', 'conta.pdf', 1), 'client', 'accepted', 'onejur', now());

-- Seven attachments: the identity again, a proof, the proof again, the petition's source, the petition, one of the same
-- bytes as firm B's document, and one whose upload lapsed unfinished.
insert into lawsuits.attachments (org_id, case_id, lawsuit_id, file_id, label, position)
select tests.id('firm_a'), tests.id('case_a'), tests.id('lawsuit'),
       pg_temp.stored(tests.id('firm_a'), 'lawsuit_attachment', x.byte, x.label || '.pdf', 1), x.label, x.position
from (values ('d', '3- CNH', 1), ('f', 'Contrato', 2), ('f', 'Contrato de novo', 3), ('c', '6- Conversas', 4),
             ('b', 'Petição', 5), ('e', 'Conta de luz', 6)) as x (byte, label, position);
insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, state, reserved_until)
values (gen_random_uuid(), tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/lawsuit_attachment/' || gen_random_uuid(),
        'lawsuit_attachment',
        '8- Planejamento.pdf', 'application/pdf', 1000, 'reserved', now() - interval '1 minute')
returning tests.keep('lapsed_file', id);
insert into lawsuits.attachments (org_id, case_id, lawsuit_id, file_id, label, position)
values (tests.id('firm_a'), tests.id('case_a'), tests.id('lawsuit'), tests.id('lapsed_file'), '8- Planejamento', 7);

-- The package takes each file once.
insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, hold_rule)
values (tests.id('firm_a'), tests.id('lawsuit'), tests.id('case_a'), 'projudi', 'building',
        private.lawsuit_fingerprint(tests.id('lawsuit')), 'protocolo-segura-v2')
returning tests.keep('package', id);
select results_eq($$ select s ->> 'label' from jsonb_array_elements(worker.package_build_target(tests.id('package'))
                     -> 'sources') s where s ->> 'key' like 'attachment:%' $$,
  $$ values ('Contrato'), ('Conta de luz') $$,
  'the package leaves out what repeats the petition, its source, the identity or an earlier proof, and the lapsed');
select is((select count(*)::int from jsonb_array_elements(worker.package_build_target(tests.id('package')) -> 'sources')
           s where s ->> 'kind' = 'identity'), 1, 'the identity goes once, as the client''s document');

-- The case reads what each one repeats.
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select a ->> 'label', a #>> '{repeats,what}', coalesce(a #>> '{repeats,kind}', a #>> '{repeats,label}')
                     from jsonb_array_elements(api.case_pieces(tests.id('case_a')) #> '{pieces,0,attachments}') a $$,
  $$ values ('3- CNH', 'document', 'identity'), ('Contrato', null, null), ('Contrato de novo', 'attachment', 'Contrato'),
            ('6- Conversas', 'petition', null), ('Petição', 'petition', null), ('Conta de luz', null, null),
            ('8- Planejamento', null, null) $$,
  'each attachment says what it repeats, never what another firm holds');
select results_eq($$ select a ->> 'label', (a ->> 'lapsed')::boolean
                     from jsonb_array_elements(api.case_pieces(tests.id('case_a')) #> '{pieces,0,attachments}') a
                     where a ->> 'state' = 'reserved' $$,
  $$ values ('8- Planejamento', true) $$, 'and whether its upload lapsed unfinished');
select is(api.case_pieces(tests.id('case_a')) #>> '{pieces,0,file,pages}', '2', 'the petition''s PDF says its pages');
select is(api.case_pieces(tests.id('case_a')) #> '{pieces,0,source}', '{"name": "6- Conversas.pdf", "pages": 2}'::jsonb,
  'and the file it came from, by its name and pages');
select tests.sign_out();
update docs.files set reserved_until = now() + interval '1 hour' where id = tests.id('lapsed_file');
select tests.sign_in(tests.id('person_a'));
select is((api.case_pieces(tests.id('case_a')) #>> '{pieces,0,attachments,6,lapsed}')::boolean, false,
  'an upload still within its time has not lapsed');
select tests.sign_out();

-- Nothing crosses firms.
select tests.sign_in(tests.id('person_b'));
select is(api.case_pieces(tests.id('case_a')), null, 'another firm reads nothing of them');
select is(jsonb_array_length(api.case_pieces(tests.id('case_b')) -> 'pieces'), 0, 'and its own case has none');
select tests.sign_out();
select ok(not exists (select 1 from lawsuits.attachments where org_id = tests.id('firm_b')),
  'firm B holds no attachment of firm A''s');

select * from finish();
