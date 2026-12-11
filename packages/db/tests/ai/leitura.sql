-- The reading of a document to start a registration (docs/PLANO.md F2.5; parity IA-064), with two firms: a person asks
-- for a reading of a file of their firm, never of another's, a rejected or unsent one, nor of a type the model does not
-- read; the same file and kind answers the reading already asked, a failed one may be asked again; at most
-- document_reads_per_day a day per firm; the job carries the firm, the worker finishes a reading once, with what
-- passed the form's checks; a firm reads only its own readings and writes none by hand; the net enqueues what has no
-- job and closes as lost what waited an hour; and a reading never holds its file: the file is taken back with it.
select plan(41);

select tests.two_firms();

create function pg_temp.file(p_firm uuid, p_state text, p_mime text, p_purpose text default 'reading',
  p_finished boolean default true) returns uuid
language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into docs.files (id, org_id, bucket, path, purpose, name, mime, bytes, sha256, state, reserved_until,
    measured_at, rejected_reason, finished_at)
  values (v, p_firm, 'firm-files', 'org/' || p_firm || '/' || p_purpose || '/' || v, p_purpose, 'documento', p_mime,
    1000, case when p_state = 'stored' then repeat('a', 64) end, p_state,
    case when p_state = 'reserved' then now() + interval '1 hour' end,
    case when p_state <> 'reserved' then now() end,
    case when p_state = 'rejected' then 'type_not_allowed' end,
    case when p_finished then now() end);
  return v;
end
$$;

select tests.keep('fa_pdf', pg_temp.file(tests.id('firm_a'), 'stored', 'application/pdf'));
select tests.keep('fa_png', pg_temp.file(tests.id('firm_a'), 'stored', 'image/png'));
select tests.keep('fa_unsent', pg_temp.file(tests.id('firm_a'), 'reserved', 'image/jpeg', 'reading', false));
select tests.keep('fa_measuring', pg_temp.file(tests.id('firm_a'), 'reserved', 'image/jpeg'));
select tests.keep('fa_rejected', pg_temp.file(tests.id('firm_a'), 'rejected', 'text/plain'));
select tests.keep('fa_heic', pg_temp.file(tests.id('firm_a'), 'stored', 'image/heic', 'upload'));
select tests.keep('fb_pdf', pg_temp.file(tests.id('firm_b'), 'stored', 'application/pdf'));

-- ---------- The data ----------

select results_eq(
  $$ select people, max_bytes, take_back_hours, mimes from ref.file_purposes where purpose = 'reading' $$,
  $$ values (true, 10485760::bigint, 24, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
       'application/vnd.openxmlformats-officedocument.wordprocessingml.document']) $$,
  'a person sends a file to be read, of the types the model reads, taken back a day after if nothing names it');
select is((select value from ref.settings where key = 'document_reads_per_day'), '200'::jsonb,
  'two hundred readings a day per firm');
select results_eq(
  $$ select lane, trigger, reconciler::text from ops.job_kinds where kind = 'ai.document_read' $$,
  $$ values ('ai-interactive', 'E', 'worker.reconcile_document_read()') $$,
  'a reading runs on the interactive lane, with its net');

-- ---------- Asking ----------

select throws_ok($$ select api.read_document(tests.id('fa_pdf'), 'identity') $$, '42501', 'no_session',
  'nobody asks with no session');

select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok($$ select api.read_document(tests.id('fa_pdf'), 'identity') $$, '42501', 'factor_due',
  'nor without the second factor');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.read_document(tests.id('fa_pdf'), 'ticket') $$, '22023', 'reading_unknown',
  'a kind of reading the core does not have');
select throws_ok($$ select api.read_document(tests.id('fb_pdf'), 'identity') $$, 'P0002', 'file_not_found',
  'a file of another firm is not found');
select throws_ok($$ select api.read_document(tests.id('fa_rejected'), 'identity') $$, '22023', 'file_rejected',
  'a rejected file');
select throws_ok($$ select api.read_document(tests.id('fa_unsent'), 'identity') $$, '22023', 'file_not_sent',
  'a file whose bytes were never sent');
select throws_ok($$ select api.read_document(tests.id('fa_heic'), 'identity') $$, '22023', 'file_not_readable',
  'a type the model does not read');
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.read_document(tests.id('fa_pdf'), 'identity') $$, '42501', 'not_in_visit',
  'never in a support visit');
select set_config('app.visit', '', true);

select tests.keep('r1', api.read_document(tests.id('fa_pdf'), 'identity'));
select results_eq(
  $$ select org_id, file_id, reading, requested_by, status from ai.document_reads where id = tests.id('r1') $$,
  $$ values (tests.id('firm_a'), tests.id('fa_pdf'), 'identity', tests.id('person_a'), 'waiting') $$,
  'a person asks for a reading of a file of their firm, and it waits');
select is(api.read_document(tests.id('fa_pdf'), 'identity'), tests.id('r1'),
  'asked again, it is the same reading');
select tests.keep('r2', api.read_document(tests.id('fa_measuring'), 'address_proof'));
select is((select status from ai.document_reads where id = tests.id('r2')), 'waiting',
  'a file still being measured is read once it is kept');
select is((select count(*)::int from ai.document_reads), 2, 'the person reads the readings of their firm');
select throws_ok($$ insert into ai.document_reads (org_id, file_id, reading) values
  (tests.id('firm_a'), tests.id('fa_png'), 'identity') $$, '42501', null, 'and writes none by hand');
select throws_ok($$ select worker.document_read_done(tests.id('r1'), null, true, null, '{}') $$, '42501', null,
  'nor finishes one');
select tests.sign_out();

select results_eq(
  $$ select org_id, state, run_at <= now() from ops.jobs where kind = 'ai.document_read' and key = tests.id('r1')::text $$,
  $$ values (tests.id('firm_a'), 'queued', true) $$,
  'its job carries the firm and is due now');
select results_eq(
  $$ select actor_type, action, entity_type, entity_id, metadata from ops.audit_events
     where action = 'ai.document_read_asked' and entity_id = tests.id('fa_pdf')::text $$,
  $$ values ('person', 'ai.document_read_asked', 'file', tests.id('fa_pdf')::text, '{"reading": "identity"}'::jsonb) $$,
  'on the record with the kind of reading, once');

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from ai.document_reads), 0, 'another firm reads none of them');
select tests.sign_out();

-- ---------- The worker ----------

select tests.as_worker();
select results_eq(
  $$ select t ->> 'org_id', t ->> 'reading', t ->> 'file_state', t ->> 'mime', t ->> 'sha256'
     from worker.document_read_target(tests.id('r1')) t $$,
  $$ values (tests.id('firm_a')::text, 'identity', 'stored', 'application/pdf', repeat('a', 64)) $$,
  'the worker learns the firm, the kind and the file');
select is((worker.document_read_target(tests.id('r2')) ->> 'file_state'), 'reserved',
  'and that a file is still being measured');
select throws_ok($$ select worker.document_read_done(tests.id('r1'), null, true, null, null) $$, '22023',
  'result_invalid', 'a reading done says what it read');
select ok(worker.document_read_done(tests.id('r1'), null, true, null,
  '{"matches": true, "person": {"values": {"full_name": "Maria da Silva"}, "read": ["full_name"]}}'),
  'the worker finishes a reading with what passed the checks');
select ok(not worker.document_read_done(tests.id('r1'), null, false, 'failed', null), 'once');
select is(worker.document_read_target(tests.id('r1')), null, 'and it is no longer a target');
select ok(worker.document_read_done(tests.id('r2'), null, false, 'image_too_large', null),
  'a reading fails with its code');
select tests.sign_out();
select results_eq(
  $$ select status, code, result -> 'person' -> 'values' ->> 'full_name', finished_at is not null
     from ai.document_reads where id in (tests.id('r1'), tests.id('r2')) order by requested_at, status $$,
  $$ values ('done', null, 'Maria da Silva', true), ('failed', 'image_too_large', null, true) $$,
  'what came of each reading is kept on its row');

select tests.sign_in(tests.id('person_a'));
select is(api.read_document(tests.id('fa_pdf'), 'identity'), tests.id('r1'), 'a reading done answers itself');
select tests.keep('r3', api.read_document(tests.id('fa_measuring'), 'address_proof'));
select isnt(tests.id('r3'), tests.id('r2'), 'a failed reading may be asked again');
select tests.keep('r4', api.read_document(tests.id('fa_pdf'), 'address_proof'));
select isnt(tests.id('r4'), tests.id('r1'), 'the same file for another kind is another reading');
select tests.sign_out();

-- ---------- The day's limit ----------

update ref.settings set value = '4'::jsonb where key = 'document_reads_per_day';
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.read_document(tests.id('fa_png'), 'case_cost') $$, '54000', 'reading_limit',
  'past the readings of the day of the firm, refused');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('rb', api.read_document(tests.id('fb_pdf'), 'filing_receipt'));
select is((select count(*)::int from ai.document_reads where id = tests.id('rb')), 1,
  'another firm counts its own');
select tests.sign_out();

-- ---------- The net ----------

delete from ops.jobs where kind = 'ai.document_read' and key in (tests.id('rb')::text, tests.id('r4')::text);
update ai.document_reads set requested_at = now() - interval '2 hours' where id = tests.id('r4');
select tests.as_worker();
select is(worker.reconcile_document_read(), 1, 'the net enqueues the reading that has no job');
select tests.sign_out();
select results_eq(
  $$ select r.status, r.code, exists (select 1 from ops.jobs j where j.kind = 'ai.document_read' and j.key = r.id::text)
     from ai.document_reads r where r.id in (tests.id('rb'), tests.id('r4')) order by r.requested_at $$,
  $$ values ('failed', 'lost', false), ('waiting', null, true) $$,
  'and closes as lost the one a person waited for more than an hour');

-- ---------- Since when the AI behind a reading is down (IA-008) ----------

select tests.sign_in(tests.id('person_a'));
select is(api.ai_down_since('caso.documento.leitura'), null, 'while the provider is up, the person reads no moment');
select tests.sign_out();
update ai.provider_health set down_since = '2099-01-01 12:00:00+00', last_code = 'auth_refused' where provider = 'anthropic';
select tests.sign_in(tests.id('person_b'));
select is(api.ai_down_since('caso.documento.leitura'), '2099-01-01 12:00:00+00'::timestamptz,
  'while it is down, a person of any firm reads since when');
select is(api.ai_down_since('tarefa.que.nao.existe'), null, 'a task with no text in force has no moment');
select tests.sign_out();
select is(api.ai_down_since('caso.documento.leitura'), null, 'and nobody signed out reads it');
update ai.provider_health set down_since = null, last_code = null where provider = 'anthropic';

-- ---------- The file ----------

update docs.files set take_back_at = now() - interval '1 minute' where id = tests.id('fb_pdf');
select tests.as_worker();
select is(worker.file_take_back(tests.id('fb_pdf')), 'taken_back', 'a reading never holds its file');
select tests.sign_out();
select is((select count(*)::int from ai.document_reads where id = tests.id('rb')), 0, 'it goes with the file');

select * from finish();
