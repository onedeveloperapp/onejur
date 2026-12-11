-- The firm's data read from its papers (docs/PLANO.md F1; parity ID-023), with two firms: who may ask for a paper to be
-- read, the Word document among the types; a reading that fills only what the record lacks, never over what a person
-- gave, marked until a person confirms it or saves the form; the line that waits for who manages; a paper of another
-- firm, and one that says nothing of it, filling nothing; the letterhead read by OneJur alone once copied; the record
-- with the fields and never the values; and nothing across firms.
select plan(37);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

create function pg_temp.file(p_firm uuid, p_mime text, p_purpose text default 'reading') returns uuid
language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'documento', p_mime,
    1000, repeat('a', 64), 'stored', now(), now());
  return v;
end
$$;
select tests.keep('pdf', pg_temp.file(tests.id('firm_a'), 'application/pdf'));
select tests.keep('docx', pg_temp.file(tests.id('firm_a'),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
select tests.keep('of_b', pg_temp.file(tests.id('firm_b'), 'application/pdf'));

-- ---------- Asking ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.read_document(%L, %L)', tests.id('pdf'), 'firm_paper'), '42501', 'not_allowed',
  'who does not manage the firm does not ask for its data to be read');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.read_document(%L, %L)', tests.id('docx'), 'identity'), '22023',
  'file_not_readable', 'a Word document is no identity');
select throws_ok(format('select api.read_document(%L, %L)', tests.id('of_b'), 'firm_paper'), 'P0002',
  'file_not_found', 'nor another firm''s paper');
select tests.keep('r1', api.read_document(tests.id('docx'), 'firm_paper'));
select tests.sign_out();

select tests.as_worker();
select is(worker.document_read_target(tests.id('r1')) ->> 'firm', 'Escritório de Teste A',
  'the worker reads the paper against the firm''s name');

-- ---------- What it fills ----------

select ok(worker.document_read_done(tests.id('r1'), null, true, null, jsonb_build_object('matches', true,
  'office', jsonb_build_object('postal_code', '74000000', 'street', 'Rua Um', 'address_number', '10',
    'city', 'Goiânia', 'uf', 'GO', 'email', 'Contato@Exemplo.Test'))), 'the paper is read');
select tests.sign_out();
select results_eq(
  format($$ select postal_code, street, number, city, uf, email, read -> 'fields', read ->> 'source'
     from core.firm_profile where org_id = %L $$, tests.id('firm_a')),
  $$ values ('74000000'::text, 'Rua Um'::text, '10'::text, 'Goiânia'::text, 'GO'::text, 'contato@exemplo.test'::text,
     '["address", "email"]'::jsonb, 'document'::text) $$,
  'what the record lacked is written, marked as read'
);
select is((select count(*)::int from ops.attention where kind = 'core.office_confirm' and org_id = tests.id('firm_a')), 1,
  'and waits for who manages to confirm');
select is(worker.attention_reconcile('core.office_confirm'), 0, 'the hourly check agrees');
select is((select count(*)::int from ops.attention where kind = 'core.setup_office' and org_id = tests.id('firm_a')), 0,
  'the office is owed no more');
select is((select count(*)::int from ops.work_ledger where kind = 'core.office_read' and org_id = tests.id('firm_a')), 1,
  'OneJur''s work is recorded');
select results_eq(
  format($$ select actor_type, metadata from ops.audit_events
    where action = 'core.firm_office_read' and org_id = %L $$, tests.id('firm_a')),
  $$ values ('system'::text, '{"source": "document", "fields": ["address", "email"]}'::jsonb) $$,
  'on the record as OneJur''s, with the fields and never the values'
);

-- A second paper, and what a person already has stays.
select tests.sign_in(tests.id('person_a'));
select tests.keep('r2', api.read_document(tests.id('pdf'), 'firm_paper'));
select tests.sign_out();
select tests.as_worker();
select ok(worker.document_read_done(tests.id('r2'), null, true, null, jsonb_build_object('matches', true,
  'office', jsonb_build_object('postal_code', '01310000', 'street', 'Avenida Dois', 'city', 'São Paulo', 'uf', 'SP',
    'email', 'outro@exemplo.test', 'phone', '6230000001', 'society_uf', 'GO', 'society_number', '1234',
    'cnpj', '11222333000181'))), 'another paper is read');
select tests.sign_out();
select results_eq(
  format($$ select street, email, phone, society_number, cnpj, read -> 'fields'
     from core.firm_profile where org_id = %L $$, tests.id('firm_a')),
  $$ values ('Rua Um'::text, 'contato@exemplo.test'::text, '6230000001'::text, '1234'::text, '11222333000181'::text,
     '["address", "cnpj", "email", "phone", "society"]'::jsonb) $$,
  'only what was still lacking is written, and the marks add up'
);

-- ---------- What fills nothing ----------

select tests.keep('p3', pg_temp.file(tests.id('firm_b'), 'application/pdf'));
select tests.sign_in(tests.id('person_b'));
select tests.keep('r3', api.read_document(tests.id('p3'), 'firm_paper'));
select tests.sign_out();
select tests.as_worker();
select ok(worker.document_read_done(tests.id('r3'), null, true, null, jsonb_build_object('matches', false,
  'office', jsonb_build_object('email', 'cliente@exemplo.test'))), 'a paper of somebody else is read');
select tests.sign_out();
select is((select count(*)::int from core.firm_profile where org_id = tests.id('firm_b')), 0, 'and fills nothing');
select is(private.fill_firm_office(tests.id('firm_b'), '{}', 'document'), '{}'::text[], 'nor does an empty reading');
select is(private.fill_firm_office(tests.id('firm_b'), '{"cnpj": "1"}', 'document'), '{}'::text[],
  'nor what the form would refuse');
select is(private.fill_firm_office(tests.id('firm_b'),
  '{"street": "Rua Três", "city": "Goiânia", "uf": "GO"}', 'document'), '{}'::text[], 'nor an address with no CEP');
select is((select count(*)::int from ops.attention where kind = 'core.office_confirm' and org_id = tests.id('firm_b')),
  0, 'nothing waits there');

-- ---------- Confirming ----------

select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select read_fields, read_source, can_edit from api.firm_profile_view() $$,
  $$ values (array['address', 'cnpj', 'email', 'phone', 'society'], 'document'::text, false) $$,
  'every person of the firm reads what was read'
);
select throws_ok('select api.confirm_firm_office()', '42501', 'not_allowed', 'and only who manages confirms it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok('select api.confirm_firm_office()', '42501', 'no_firm', 'with the second factor');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.confirm_firm_office(), 'confirmed', 'who manages says it is right');
select is(api.confirm_firm_office(), 'unchanged', 'once');
select is((select read_fields from api.firm_profile_view()), null, 'the mark is gone');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'core.office_confirm' and org_id = tests.id('firm_a')), 0,
  'and so is what waited');
select is((select count(*)::int from ops.audit_events where action = 'core.firm_office_confirmed'
  and actor_id = tests.id('person_a')), 1, 'on the record');

-- Saving the form confirms what was read too.
update core.firm_profile set cnpj = null where org_id = tests.id('firm_a');
select is(private.fill_firm_office(tests.id('firm_a'), '{"cnpj": "11222333000181"}', 'document'), array['cnpj'],
  'a CNPJ is read later');
select tests.sign_in(tests.id('person_a'));
select is(api.set_firm_office('74000000', 'Rua Um', '10', null, null, 'Goiânia', 'GO', 'contato@exemplo.test', 'GO',
  '1234', '11.222.333/0001-81', '(62) 3000-0001'), 'changed', 'the form saved as it stands confirms it');
select is((select read_fields from api.firm_profile_view()), null, 'the mark leaves with the save');
select throws_ok($$ select api.set_firm_office(null, null, null, null, null, null, null, null, null, null, '1') $$,
  '22023', 'cnpj_invalid', 'a CNPJ of one digit is refused');
select throws_ok($$ select api.set_firm_office(null, null, null, null, null, null, null, null, null, null, null, '1') $$,
  '22023', 'phone_invalid', 'and so is a telephone of one');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'core.office_confirm' and org_id = tests.id('firm_a')), 0,
  'nothing waits');

-- ---------- The letterhead, read by OneJur alone ----------

select tests.keep('source_b', pg_temp.file(tests.id('firm_b'), 'application/pdf', 'letterhead'));
select tests.keep('paper_b', pg_temp.file(tests.id('firm_b'), 'application/pdf', 'letterhead_paper'));
insert into core.firm_letterheads (org_id, source_file_id, updated_by)
values (tests.id('firm_b'), tests.id('source_b'), tests.id('person_b'));
select tests.as_worker();
select is(worker.letterhead_converted(tests.id('firm_b'), tests.id('source_b'), tests.id('paper_b'),
  '{"pages": 1}'::jsonb, null), 'ready', 'the letterhead is copied');
select tests.sign_out();
select results_eq(
  format($$ select r.file_id, r.requested_by, j.lane from ai.document_reads r
    join ops.jobs j on j.kind = 'ai.document_read' and j.key = r.id::text
    where r.org_id = %L and r.reading = 'firm_paper' and r.status = 'waiting' $$, tests.id('firm_b')),
  format($$ values (%L::uuid, %L::uuid, 'ai-interactive'::text) $$, tests.id('paper_b'), tests.id('person_b')),
  'and OneJur reads the paper with nobody asking'
);
select tests.keep('r4', (select id from ai.document_reads where file_id = tests.id('paper_b')));
select tests.as_worker();
select ok(worker.document_read_done(tests.id('r4'), null, true, null, jsonb_build_object('matches', true,
  'office', jsonb_build_object('email', 'b@exemplo.test'))), 'the paper is read');
select tests.sign_out();
select results_eq(
  format($$ select email, read ->> 'source' from core.firm_profile where org_id = %L $$, tests.id('firm_b')),
  $$ values ('b@exemplo.test'::text, 'letterhead'::text) $$,
  'what the letterhead says of the firm is the firm''s'
);

select * from finish();
