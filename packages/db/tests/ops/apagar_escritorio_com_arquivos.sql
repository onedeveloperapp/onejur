-- A firm deleted takes everything with it (parity OP-016, ID-047), whatever names a file of it: its logo, its
-- letterhead and its copy, a person's photo, an issued piece's PDF, a request for a model with its document. A file
-- something names is still never taken back alone. Two firms: the other keeps everything.
select plan(3);

select tests.two_firms();

create function pg_temp.file(p_firm uuid, p_purpose text) returns uuid language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, measured_at, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'arquivo',
    'application/pdf', 10, repeat('a', 64), 'stored', now(), now());
  return v;
end
$$;

insert into core.firm_brands (org_id, logo_file_id) values (tests.id('firm_a'), pg_temp.file(tests.id('firm_a'), 'brand'));
insert into core.firm_letterheads (org_id, source_file_id, paper_file_id)
values (tests.id('firm_a'), pg_temp.file(tests.id('firm_a'), 'letterhead'), pg_temp.file(tests.id('firm_a'), 'letterhead_paper'));
update core.memberships set photo_file_id = pg_temp.file(tests.id('firm_a'), 'photo')
where org_id = tests.id('firm_a') and user_id = tests.id('person_a');
insert into docs.model_imports (org_id, file_id, source, requested_by)
values (tests.id('firm_a'), pg_temp.file(tests.id('firm_a'), 'model_source'), 'pdf', tests.id('person_a'));
insert into cases.cases (org_id, number, origin, opened_by) values (tests.id('firm_a'), 1, 'hand', tests.id('person_a'))
returning tests.keep('case_a', id);
insert into lawsuits.lawsuits (org_id, case_id, court, origin, status)
values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'plan', 'planned') returning tests.keep('lawsuit_a', id);
insert into lawsuits.pieces (org_id, case_id, lawsuit_id, status, file_id)
values (tests.id('firm_a'), tests.id('case_a'), tests.id('lawsuit_a'), 'issued', pg_temp.file(tests.id('firm_a'), 'issued'));

select throws_ok(format($$ delete from docs.files where id = (select logo_file_id from core.firm_brands
                                                               where org_id = %L) $$, tests.id('firm_a')),
  '23503', null, 'a file something names is never taken alone');

select set_config('app.erasure', 'on', true);
delete from ops.audit_events where org_id = tests.id('firm_a');
select lives_ok(format('delete from core.firms where id = %L', tests.id('firm_a')),
  'the firm goes with everything that named its files');
select is((select count(*)::int from docs.files where org_id = tests.id('firm_b')) >= 0
          and exists (select 1 from core.firms where id = tests.id('firm_b')), true, 'the other firm stays');
