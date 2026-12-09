-- The firm's files (parity CA-055 and CA-056), with two firms: the reservation and its refusals, the end of the
-- upload, the worker's measure that keeps or rejects, the reservation that expires, the file taken back only when
-- nothing names it, and bytes removed only when no row keeps them.
select plan(44);

select tests.two_firms();

-- A purpose that takes files back, and a table that names a file, only for this file.
insert into ref.file_purposes (purpose, people, max_bytes, mimes, take_back_hours, description)
values ('tests_volta', true, 1000, array['application/pdf'], 24, 'Um propósito de teste que devolve arquivos.');
create table tests.uses (file_id uuid not null references docs.files (id) on delete restrict);
grant all on tests.uses to public;

-- ---------- The reservation ----------

select throws_ok($$ select * from api.file_reserve('upload', 'a.pdf', 'application/pdf', 10) $$, '42501', 'no_session', 'nobody reserves with no session');

select tests.sign_in(tests.id('person_a'));
select tests.keep('f1', (select file_id from api.file_reserve('upload', '  Contrato de teste.pdf ', 'application/pdf', 5000)));
select results_eq(
  $$ select org_id, purpose, name, state, mime, bytes, bucket, path from docs.files where id = tests.id('f1') $$,
  $$ values (tests.id('firm_a'), 'upload', 'Contrato de teste.pdf', 'reserved', 'application/pdf', 5000::bigint, 'firm-files',
            'org/' || tests.id('firm_a') || '/upload/' || tests.id('f1')) $$,
  'a person reserves an upload for their firm, under org/<firm>/<purpose>/<file>'
);
select ok(
  (select reserved_until between now() + interval '124 minutes' and now() + interval '126 minutes' from docs.files where id = tests.id('f1')),
  'the reservation outlives the two hours of the upload address'
);
select throws_ok($$ select * from api.file_reserve('nada', 'a.pdf', 'application/pdf', 10) $$, '22023', 'purpose_unknown', 'a purpose that does not exist');
select throws_ok($$ select * from api.file_reserve('issued', 'a.pdf', 'application/pdf', 10) $$, '42501', 'purpose_not_allowed', 'a purpose only the platform writes');
select throws_ok($$ select * from api.file_reserve('upload', 'a.html', 'text/html', 10) $$, '22023', 'type_not_allowed', 'a type the purpose does not take');
select throws_ok($$ select * from api.file_reserve('upload', 'a.pdf', 'application/pdf', 31457281) $$, '22023', 'too_large', 'more than the purpose takes');
select throws_ok($$ select * from api.file_reserve('upload', 'a.pdf', 'application/pdf', 0) $$, '22023', 'size_invalid', 'no size');
select throws_ok($$ select * from api.file_reserve('upload', E'a\npdf', 'application/pdf', 10) $$, '22023', 'name_invalid', 'a name a screen cannot show');
select throws_ok($$ select * from api.file_reserve('upload', '   ', 'application/pdf', 10) $$, '22023', 'name_invalid', 'a blank name');
select tests.keep('f0', (select file_id from api.file_reserve('upload', 'foto.heic', '', 10)));
select is(
  (select mime from docs.files where id = tests.id('f0')),
  'application/octet-stream',
  'a type the browser did not know is no refusal: the bytes decide'
);
select set_config('app.visit', 'on', true);
select throws_ok($$ select * from api.file_reserve('upload', 'a.pdf', 'application/pdf', 10) $$, '42501', 'not_in_visit', 'never in a support visit');
select set_config('app.visit', '', true);
select throws_ok($$ insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes) values (tests.id('firm_a'), 'firm-files', 'x', 'upload', 'x', 'application/pdf', 1) $$, '42501', null, 'a person never writes the row by hand');
select throws_ok($$ select worker.file_measured(tests.id('f1'), repeat('a', 64), 10, 'application/pdf', 1) $$, '42501', null, 'nor measures it');
select tests.sign_out();

select results_eq(
  $$ select actor_type, action, entity_id from ops.audit_events where entity_id = tests.id('f1')::text $$,
  $$ values ('person', 'docs.file_reserved', tests.id('f1')::text) $$,
  'the reservation is audited, as the person''s'
);
select ok(
  (select run_at = (select reserved_until from docs.files where id = tests.id('f1'))
   from ops.jobs where kind = 'docs.expire_reservation' and key = tests.id('f1')::text and state = 'queued'),
  'its expiry is queued for the instant it ends'
);

-- ---------- The other firm ----------

select tests.sign_in(tests.id('person_b'));
select is((select count(*)::int from docs.files), 0, 'B reads nothing of A''s files');
select throws_ok($$ select api.file_finish(tests.id('f1')) $$, 'P0002', 'file_not_found', 'nor finishes A''s upload');
select tests.sign_out();

-- ---------- The end of the upload and the measure ----------

select tests.sign_in(tests.id('person_a'));
select is(api.file_finish(tests.id('f1')), 'measuring', 'the person says the bytes are up');
select tests.sign_out();
select is(
  (select count(*)::int from ops.jobs where kind = 'docs.file_measure' and key = tests.id('f1')::text and state = 'queued' and lane = 'core'),
  1,
  'and the measure is queued on the core lane, now'
);

select tests.as_worker();
select results_eq(
  $$ select bucket, path, max_bytes from worker.file_measuring(tests.id('f1')) $$,
  $$ values ('firm-files', 'org/' || tests.id('firm_a') || '/upload/' || tests.id('f1'), 31457280::bigint) $$,
  'the worker reads where the bytes are and the largest size the purpose takes'
);
select is(worker.file_measured(tests.id('f1'), repeat('ab', 32), 4321, 'application/pdf', 3), 'stored', 'a PDF within the limit is kept');
select is(worker.file_measured(tests.id('f1'), repeat('cd', 32), 1, 'text/html', null), 'stored', 'measured once: a second measure changes nothing');
select is_empty($$ select * from worker.file_measuring(tests.id('f1')) $$, 'a kept file is not measured again');
select tests.sign_out();
select results_eq(
  $$ select state, sha256, bytes, mime, pages, rejected_reason from docs.files where id = tests.id('f1') $$,
  $$ values ('stored', repeat('ab', 32), 4321::bigint, 'application/pdf', 3, null::text) $$,
  'the row keeps what the bytes are, not what was declared'
);
select is(
  (select actor_type from ops.audit_events where entity_id = tests.id('f1')::text and action = 'docs.file_stored'),
  'system',
  'the measure is audited as the platform''s'
);
select tests.sign_in(tests.id('person_a'));
select is(api.file_finish(tests.id('f1')), 'stored', 'finishing again answers the state');
select tests.keep('f2', (select file_id from api.file_reserve('upload', 'pagina.pdf', 'application/pdf', 300)));
select tests.keep('f3', (select file_id from api.file_reserve('upload', 'sumiu.pdf', 'application/pdf', 300)));
select tests.sign_out();

select tests.as_worker();
select is(worker.file_measured(tests.id('f2'), repeat('ef', 32), 300, 'text/html', null), 'rejected', 'a page renamed to .pdf is rejected');
select is(worker.file_measured(tests.id('f3'), null, null, null, null, 'not_uploaded'), 'rejected', 'no bytes at the path is rejected too');
select tests.sign_out();
select results_eq(
  $$ select id, rejected_reason, mime, sha256 from docs.files where id in (tests.id('f2'), tests.id('f3')) order by rejected_reason $$,
  $$ values (tests.id('f3'), 'not_uploaded', 'application/pdf', null::text), (tests.id('f2'), 'type_not_allowed', 'text/html', null::text) $$,
  'each with its reason, and the type its bytes said'
);
select is(
  (select payload from ops.jobs where kind = 'ops.storage_remove' and key = 'firm-files:org/' || tests.id('firm_a') || '/upload/' || tests.id('f2')),
  jsonb_build_object('bucket', 'firm-files', 'path', 'org/' || tests.id('firm_a') || '/upload/' || tests.id('f2')),
  'a rejected file''s bytes are queued for removal'
);

-- ---------- Bytes removed only when no row keeps them ----------

select tests.as_worker();
select is(
  worker.storage_removable('firm-files', array[
    'org/' || tests.id('firm_a') || '/upload/' || tests.id('f1'),
    'org/' || tests.id('firm_a') || '/upload/' || tests.id('f2'),
    'org/sem-registro/x'
  ]),
  array['org/' || tests.id('firm_a') || '/upload/' || tests.id('f2'), 'org/sem-registro/x'],
  'of the paths asked, only those no reserved or stored row names may go'
);
select tests.sign_out();

-- ---------- The reservation that expires ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('f4', (select file_id from api.file_reserve('upload', 'esquecido.pdf', 'application/pdf', 300)));
select tests.sign_out();
select tests.as_worker();
select is(worker.reservation_expire(tests.id('f4')), 'not_due', 'a reservation in its time stays');
select tests.sign_out();
update docs.files set reserved_until = now() - interval '1 minute' where id = tests.id('f4');
select private.enqueue('docs.file_measure', tests.id('f4')::text, tests.id('firm_a'));
select tests.as_worker();
select is(worker.reservation_expire(tests.id('f4')), 'measuring', 'with its measure due, the expiry waits for it');
select tests.sign_out();
delete from ops.jobs where kind = 'docs.file_measure' and key = tests.id('f4')::text;
select tests.as_worker();
select is(worker.reservation_expire(tests.id('f4')), 'expired', 'past its time and with no measure, it is forgotten');
select tests.sign_out();
select is((select count(*)::int from docs.files where id = tests.id('f4')), 0, 'its row is gone');
select ok(
  exists (select 1 from ops.jobs where kind = 'ops.storage_remove' and key = 'firm-files:org/' || tests.id('firm_a') || '/upload/' || tests.id('f4'))
  and exists (select 1 from ops.audit_events where action = 'docs.file_expired' and entity_id = tests.id('f4')::text),
  'audited, and whatever bytes reached it are queued for removal'
);

-- ---------- A file taken back only when nothing names it ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('f5', (select file_id from api.file_reserve('tests_volta', 'usado.pdf', 'application/pdf', 300)));
select tests.keep('f6', (select file_id from api.file_reserve('tests_volta', 'solto.pdf', 'application/pdf', 300)));
select tests.sign_out();
select tests.as_worker();
select worker.file_measured(tests.id('f5'), repeat('01', 32), 300, 'application/pdf', 1);
select worker.file_measured(tests.id('f6'), repeat('02', 32), 300, 'application/pdf', 1);
select tests.sign_out();
select ok(
  (select run_at = (select created_at + interval '24 hours' from docs.files where id = tests.id('f6'))
   from ops.jobs where kind = 'docs.take_back_upload' and key = tests.id('f6')::text),
  'a kept file of a purpose that takes files back is due its hours after the reservation'
);
insert into tests.uses (file_id) values (tests.id('f5'));
-- The time of a pgTAP file does not move: the instant is brought to now instead.
update docs.files set take_back_at = now() where id in (tests.id('f5'), tests.id('f6'));
select tests.as_worker();
select is(worker.file_take_back(tests.id('f5')), 'in_use', 'a file something names stays');
select is(worker.file_take_back(tests.id('f6')), 'taken_back', 'a file nothing names is taken back');
select is(worker.file_take_back(tests.id('f1')), 'nothing', 'a file of a purpose that takes nothing back stays, whatever job names it');
select tests.sign_out();
select results_eq(
  $$ select id from docs.files where id in (tests.id('f5'), tests.id('f6')) $$,
  $$ values (tests.id('f5')) $$,
  'the row of the file in use stays, the other''s goes'
);
select ok(
  exists (select 1 from ops.jobs where kind = 'ops.storage_remove' and key = 'firm-files:org/' || tests.id('firm_a') || '/tests_volta/' || tests.id('f6')),
  'and only then are its bytes queued for removal'
);

-- ---------- The bucket ----------

select results_eq(
  $$ select public, file_size_limit from storage.buckets where id = 'firm-files' $$,
  $$ values (false, 31457280::bigint) $$,
  'the bucket is private, limited to the largest purpose'
);

select * from finish();
