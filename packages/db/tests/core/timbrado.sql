-- The firm's letterhead (docs/PLANO.md F1; parity ID-033, IA-062), with two firms: the files it takes (a Word document
-- or a PDF, of ten megabytes at most), the letterhead given while its file is measured and the copy queued for the
-- worker, the paper's place reserved and the copy recorded (ready with the line to confirm, the bell and OneJur's work,
-- or failed with why, a paper too heavy among them), the confirmation only of a paper that is ready, a new letterhead that takes the old files back
-- and makes a late copy stale, the removal, who may change it and who only reads it, the visit, the net that finds a
-- copy with no job, the record, and nothing across firms.
select plan(44);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

-- ---------- The letterhead's files ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from api.file_reserve('letterhead', 'timbrado.png', 'image/png', 5000) $$, '22023',
  'type_not_allowed', 'a letterhead is a Word document or a PDF');
select throws_ok($$ select * from api.file_reserve('letterhead', 'timbrado.pdf', 'application/pdf', 10485761) $$,
  '22023', 'too_large', 'of ten megabytes at most');
select throws_ok($$ select * from api.file_reserve('letterhead_paper', 'papel.pdf', 'application/pdf', 5000) $$,
  '42501', 'purpose_not_allowed', 'the paper is OneJur''s to write, never a person''s to send');
select tests.keep('f1', (select file_id from api.file_reserve('letterhead', 'timbrado.docx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 5000)));
select throws_ok(format('select api.set_firm_letterhead(%L)', tests.id('f1')), '22023', 'file_not_sent',
  'a letterhead whose bytes never arrived is no letterhead');
select is(api.file_finish(tests.id('f1')), 'measuring', 'the Word document is sent and the worker measures it');

-- ---------- Given while it is measured, and the copy queued ----------

select is(api.set_firm_letterhead(tests.id('f1')), 'set', 'who manages the firm gives the letterhead');
select results_eq(
  $$ select source_file_id, source_name, source_state, state, paper, confirmed_at, can_edit
     from api.firm_letterhead_view() $$,
  format($$ values (%L::uuid, 'timbrado.docx', 'reserved', 'converting', null::jsonb, null::timestamptz, true) $$,
    tests.id('f1')),
  'the card reads the letterhead still being measured, and its copy under way'
);
select is(api.set_firm_letterhead(tests.id('f1')), 'unchanged', 'the same file changes nothing');
select throws_ok($$ select api.confirm_firm_letterhead() $$, '22023', 'paper_not_ready',
  'a paper still being copied cannot be confirmed');
select tests.sign_out();
select is(
  (select count(*)::int from ops.jobs where kind = 'core.letterhead_convert' and key = tests.id('firm_a')::text
     and state = 'queued' and lane = 'render'),
  1,
  'the copy is queued once, on the render lane, keyed by the firm'
);

-- ---------- The worker copies the paper ----------

select tests.as_worker();
select results_eq(
  format($$ select source_file_id, file_state from worker.letterhead_target(%L) $$, tests.id('firm_a')),
  format($$ values (%L::uuid, 'reserved') $$, tests.id('f1')),
  'the worker reads the file still being measured, and waits'
);
select is(
  (select paper_most from worker.letterhead_target(tests.id('firm_a'))),
  1572864::bigint,
  'the copied paper may weigh 1.5 MB at most, read from its purpose'
);
select is(worker.file_measured(tests.id('f1'), repeat('ab', 32), 5000,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', null), 'stored', 'the Word document is kept');
select is_empty(
  format($$ select * from worker.letterhead_paper_reserve(%L, gen_random_uuid(), 3000) $$, tests.id('firm_a')),
  'the paper of a letterhead the firm no longer has gets no place'
);
select tests.keep('p1', (select file_id from worker.letterhead_paper_reserve(tests.id('firm_a'), tests.id('f1'), 3000)));
select tests.sign_out();
select results_eq(
  $$ select purpose, state, finished_at, uploaded_by from docs.files where id = tests.id('p1') $$,
  $$ values ('letterhead_paper', 'reserved', null::timestamptz, null::uuid) $$,
  'the paper''s place is reserved by the worker, never marked as sent by a person'
);
select is(
  (select count(*)::int from ops.jobs where kind = 'docs.expire_reservation' and key = tests.id('p1')::text),
  1,
  'and forgotten with its bytes if the copy never ends'
);
select tests.as_worker();
select is(worker.file_measured(tests.id('p1'), repeat('cd', 32), 3000, 'application/pdf', 2), 'stored',
  'the paper''s bytes are measured and kept');
select is(worker.letterhead_converted(tests.id('firm_a'), tests.id('f1'), tests.id('p1'),
  '{"kind": "word", "pages": 2, "stripped": true, "missing": ["Aptos Light"], "converter": "fake",
    "first": {"header": 90, "footer": 40, "margins": {"top": 100, "bottom": 50, "left": 85, "right": 57}},
    "rest": {"header": 60, "footer": 40, "margins": {"top": 70, "bottom": 50, "left": 85, "right": 57}}}'::jsonb,
  null),
  'ready', 'the copy is recorded');
select is(worker.attention_reconcile('core.letterhead_confirm'), 0, 'the hourly check finds nothing to correct');
select tests.sign_out();
select results_eq(
  $$ select subject_type, subject_id from ops.attention where kind = 'core.letterhead_confirm' $$,
  format($$ values ('letterhead', %L) $$, tests.id('firm_a')),
  'the paper ready waits for who manages the firm to confirm it'
);
select results_eq(
  $$ select user_id, message_key from msg.notifications where kind = 'core.letterhead' $$,
  format($$ values (%L::uuid, 'identidade.notice_letterhead_ready') $$, tests.id('person_a')),
  'the bell of who sent it says so'
);
select is(
  (select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and kind = 'core.letterhead_copied'),
  1,
  'and the copy is OneJur''s work'
);

-- ---------- Read, and confirmed ----------

select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select state, paper, can_edit from api.firm_letterhead_view() $$,
  $$ values ('ready', '{"kind": "word", "pages": 2, "stripped": true, "missing": ["Aptos Light"],
    "first": {"header": 90, "footer": 40, "margins": {"top": 100, "bottom": 50, "left": 85, "right": 57}},
    "rest": {"header": 60, "footer": 40, "margins": {"top": 70, "bottom": 50, "left": 85, "right": 57}}}'::jsonb,
    false) $$,
  'a lawyer reads the paper and what OneJur found in it, and may not change it'
);
select throws_ok($$ select api.confirm_firm_letterhead() $$, '42501', 'not_allowed', 'a lawyer cannot confirm it');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.confirm_firm_letterhead() $$, '42501', 'in_visit', 'a visit cannot confirm it');
select throws_ok(format('select api.set_firm_letterhead(%L)', tests.id('f1')), '42501', 'in_visit',
  'nor give a letterhead');
select set_config('app.visit', 'off', true);
select is(api.confirm_firm_letterhead(), 'confirmed', 'who manages the firm confirms the paper it saw');
select is(api.confirm_firm_letterhead(), 'unchanged', 'confirmed twice changes nothing');
select tests.sign_out();
select is((select count(*)::int from ops.attention where kind = 'core.letterhead_confirm'), 0,
  'and the line leaves');

-- ---------- A new letterhead ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('f2', (select file_id from api.file_reserve('letterhead', 'timbrado.pdf', 'application/pdf', 4000)));
select api.file_finish(tests.id('f2'));
select is(api.set_firm_letterhead(tests.id('f2')), 'set', 'a new letterhead replaces the old one');
select results_eq(
  $$ select state, paper, confirmed_at from api.firm_letterhead_view() $$,
  $$ values ('converting', null::jsonb, null::timestamptz) $$,
  'its paper is copied again and waits for its own confirmation'
);
select tests.sign_out();
select is(
  (select count(*)::int from docs.files where id in (tests.id('f1'), tests.id('p1')) and take_back_at <= now()),
  2,
  'the old letterhead and its paper are due back at once'
);
select tests.as_worker();
select is(worker.file_measured(tests.id('f2'), repeat('ef', 32), 4000, 'application/pdf', 1), 'stored',
  'the new PDF is kept');
select is(worker.letterhead_converted(tests.id('firm_a'), tests.id('f1'), null, null, 'empty'), 'stale',
  'a copy of the old letterhead that ends late is stale');
select is(worker.letterhead_converted(tests.id('firm_a'), tests.id('f2'), null, null, 'empty'), 'failed',
  'a paper with nothing printed is a copy that failed');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select results_eq(
  $$ select state, problem from api.firm_letterhead_view() $$,
  $$ values ('failed', 'empty') $$,
  'the card says why'
);
select throws_ok($$ select api.confirm_firm_letterhead() $$, '22023', 'paper_not_ready',
  'and a paper OneJur could not copy cannot be confirmed');

-- ---------- Removed ----------

select is(api.remove_firm_letterhead(), 'removed', 'who manages the firm takes the letterhead away');
select is(api.remove_firm_letterhead(), 'unchanged', 'taken away twice changes nothing');
select tests.sign_out();
select ok((select take_back_at <= now() from docs.files where id = tests.id('f2')), 'its file is due back at once');

-- ---------- Nothing across firms, and the net ----------

select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select state, can_edit from api.firm_letterhead_view() $$,
  $$ values (null::text, true) $$,
  'the other firm reads no letterhead of its own'
);
select throws_ok(format('select api.set_firm_letterhead(%L)', tests.id('f2')), 'P0002', 'file_not_found',
  'nor gives the first firm''s file as its letterhead');
select tests.keep('fb', (select file_id from api.file_reserve('letterhead', 'papel.pdf', 'application/pdf', 4000)));
select api.file_finish(tests.id('fb'));
select api.set_firm_letterhead(tests.id('fb'));
select tests.sign_out();
delete from ops.jobs where kind = 'core.letterhead_convert' and key = tests.id('firm_b')::text;
select tests.as_worker();
select is(worker.reconcile_letterhead_convert(), 1, 'a copy with no job is queued again by the hourly net');
select tests.sign_out();

-- ---------- On the record ----------

select results_eq(
  $$ select action, count(*)::int from ops.audit_events where org_id = tests.id('firm_a')
       and action like 'core.letterhead%' group by action order by action $$,
  $$ values ('core.letterhead_confirmed', 1), ('core.letterhead_removed', 1), ('core.letterhead_set', 2) $$,
  'each change of the letterhead is on the record'
);

select * from finish();
