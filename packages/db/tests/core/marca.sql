-- The firm's brand (docs/PLANO.md F1; parity ID-032), with two firms: the logo's files (a PNG only, of a size the
-- purpose takes, checked again by the worker's measure), the logo given with the colour OneJur read of it, the colour a
-- person chooses and gives back to the logo, the logo replaced and the old one taken back while the one in use is held,
-- who may change the brand and who only reads it, the visit, the record, and nothing across firms.
select plan(41);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

-- ---------- The logo's files ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select * from api.file_reserve('brand', 'logo.jpg', 'image/jpeg', 5000) $$, '22023', 'type_not_allowed',
  'the brand takes a PNG only: the browser makes one of any image');
select throws_ok($$ select * from api.file_reserve('brand', 'logo.png', 'image/png', 2097153) $$, '22023', 'too_large',
  'and of two megabytes at most');
select tests.keep('f0', (select file_id from api.file_reserve('brand', 'logo.png', 'image/png', 5000)));
select throws_ok(format('select api.set_firm_logo(%L, null)', tests.id('f0')), '22023', 'file_not_sent',
  'a logo whose bytes never arrived is no logo');
select tests.keep('f1', (select file_id from api.file_reserve('brand', 'logo.png', 'image/png', 5000)));
select is(api.file_finish(tests.id('f1')), 'measuring', 'the logo is sent and the worker measures it');
select tests.keep('f_upload', (select file_id from api.file_reserve('upload', 'contrato.pdf', 'application/pdf', 5000)));
select api.file_finish(tests.id('f_upload'));
select throws_ok(format('select api.set_firm_logo(%L, null)', tests.id('f_upload')), 'P0002', 'file_not_found',
  'a file of another purpose is never the logo');

-- ---------- The logo given, while it is measured ----------

select throws_ok(format('select api.set_firm_logo(%L, %L)', tests.id('f1'), 'azul'), '22023', 'color_invalid',
  'a colour is #rrggbb');
select is(api.set_firm_logo(tests.id('f1'), '#1A2B3C'), 'set', 'who manages the firm gives the logo with the colour read');
select results_eq(
  $$ select logo_file_id, logo_state, logo_color, color, color_from, can_edit from api.firm_brand_view() $$,
  format($$ values (%L::uuid, 'reserved', '#1a2b3c', '#1a2b3c', 'logo', true) $$, tests.id('f1')),
  'the card reads the logo still being measured, and the colour read of it as the firm''s'
);
select is(api.set_firm_logo(tests.id('f1'), '#1a2b3c'), 'unchanged', 'the same logo and colour change nothing');
select tests.sign_out();

select tests.as_worker();
select is(worker.file_measured(tests.id('f1'), repeat('ab', 32), 4321, 'image/png', null, null, 800, 400), 'stored',
  'a PNG that fits 800 by 400 is kept');
select tests.sign_out();
select results_eq(
  $$ select state, width, height from docs.files where id = tests.id('f1') $$,
  $$ values ('stored', 800, 400) $$,
  'with its size'
);

-- ---------- The measure refuses an image too large or unreadable ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('f2', (select file_id from api.file_reserve('brand', 'grande.png', 'image/png', 5000)));
select tests.keep('f3', (select file_id from api.file_reserve('brand', 'quebrado.png', 'image/png', 5000)));
select tests.sign_out();
select tests.as_worker();
select is(worker.file_measured(tests.id('f2'), repeat('cd', 32), 4321, 'image/png', null, null, 900, 300), 'rejected',
  'a PNG wider than 800 is rejected');
select is(worker.file_measured(tests.id('f3'), repeat('ef', 32), 4321, 'image/png', null), 'rejected',
  'and one whose size could not be read');
select tests.sign_out();
select results_eq(
  $$ select id, rejected_reason, width from docs.files where id in (tests.id('f2'), tests.id('f3')) order by rejected_reason $$,
  format($$ values (%L::uuid, 'image_too_large', null::int), (%L::uuid, 'image_unreadable', null::int) $$,
    tests.id('f2'), tests.id('f3')),
  'each with why, and no size kept'
);
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.set_firm_logo(%L, null)', tests.id('f2')), '22023', 'file_rejected',
  'a rejected file is never the logo');

-- ---------- The colour a person chooses, and gives back to the logo ----------

select is(api.set_firm_color('#00FF00'), 'set', 'who manages the firm chooses another colour');
select results_eq(
  $$ select logo_color, color, color_from from api.firm_brand_view() $$,
  $$ values ('#1a2b3c', '#00ff00', 'person') $$,
  'the colour read stays beside the one chosen'
);
select throws_ok($$ select api.set_firm_color('verde') $$, '22023', 'color_invalid', 'a colour is #rrggbb');

-- ---------- The logo replaced ----------

select tests.keep('f4', (select file_id from api.file_reserve('brand', 'novo.png', 'image/png', 5000)));
select api.file_finish(tests.id('f4'));
select tests.sign_out();
select tests.as_worker();
select worker.file_measured(tests.id('f4'), repeat('01', 32), 4321, 'image/png', null, null, 400, 200);
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.set_firm_logo(tests.id('f4'), '#123456'), 'set', 'a new logo replaces the old one');
select results_eq(
  $$ select logo_file_id, logo_state, logo_width, logo_height, logo_color, color, color_from from api.firm_brand_view() $$,
  format($$ values (%L::uuid, 'stored', 400, 200, '#123456', '#00ff00', 'person') $$, tests.id('f4')),
  'a colour a person chose stays over the new logo''s'
);
select tests.sign_out();
select ok((select take_back_at <= now() from docs.files where id = tests.id('f1')), 'the old logo is due back at once');
select is(
  (select count(*)::int from ops.jobs where kind = 'docs.take_back_upload' and key = tests.id('f1')::text
     and state = 'queued' and run_at <= now()),
  1,
  'and its take-back is queued now'
);
select tests.as_worker();
select is(worker.file_take_back(tests.id('f1')), 'taken_back', 'the old logo is taken back');
select tests.sign_out();
update docs.files set take_back_at = now() - interval '1 minute' where id = tests.id('f4');
select tests.as_worker();
select is(worker.file_take_back(tests.id('f4')), 'in_use', 'the logo in use is held by the brand');
select tests.sign_out();
select is((select take_back_at from docs.files where id = tests.id('f4')), null, 'and is no longer due');

select tests.sign_in(tests.id('person_a'));
select is(api.set_firm_color(null), 'set', 'the choice given back to the logo');
select results_eq(
  $$ select color, color_from from api.firm_brand_view() $$,
  $$ values ('#123456', 'logo') $$,
  'the firm''s colour is the logo''s again'
);
select is(api.set_firm_color(null), 'unchanged', 'given back twice changes nothing');

-- ---------- Never in a support visit ----------

select set_config('app.visit', 'on', true);
select throws_ok($$ select api.set_firm_color('#000000') $$, '42501', 'in_visit', 'a visit cannot choose the colour');
select throws_ok(format('select api.set_firm_logo(%L, null)', tests.id('f4')), '42501', 'in_visit',
  'nor give the logo');
select set_config('app.visit', 'off', true);
select tests.sign_out();

-- ---------- A lawyer reads it and changes nothing ----------

select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select color, can_edit from api.firm_brand_view() $$,
  $$ values ('#123456', false) $$,
  'a lawyer reads the brand, and may not change it'
);
select throws_ok($$ select api.set_firm_color('#000000') $$, '42501', 'not_allowed', 'a lawyer cannot choose the colour');
select throws_ok(format('select api.set_firm_logo(%L, null)', tests.id('f4')), '42501', 'not_allowed',
  'nor give the logo');
select tests.sign_out();

-- ---------- Nothing across firms ----------

select tests.sign_in(tests.id('person_b'));
select results_eq(
  $$ select logo_file_id, color, can_edit from api.firm_brand_view() $$,
  $$ values (null::uuid, null::text, true) $$,
  'the other firm reads no brand of its own'
);
select is_empty($$ select * from core.firm_brands $$, 'nor the first firm''s row');
select throws_ok(format('select api.set_firm_logo(%L, null)', tests.id('f4')), 'P0002', 'file_not_found',
  'nor gives the first firm''s file as its logo');
select is(api.set_firm_color('#abcdef'), 'set', 'a firm with no logo may choose a colour');
select results_eq(
  $$ select logo_file_id, logo_color, color, color_from from api.firm_brand_view() $$,
  $$ values (null::uuid, null::text, '#abcdef', 'person') $$,
  'and keeps it with no logo'
);
select tests.sign_out();

-- ---------- On the record ----------

select results_eq(
  $$ select action, count(*)::int from ops.audit_events
     where org_id = tests.id('firm_a') and action in ('core.logo_set', 'core.color_set') group by action order by action $$,
  $$ values ('core.color_set', 2), ('core.logo_set', 2) $$,
  'each change of the brand is on the record'
);
select is(
  (select count(*)::int from ops.work_ledger where org_id = tests.id('firm_a') and kind = 'core.logo_color_read'),
  2,
  'and each colour read is OneJur''s work'
);
select results_eq(
  $$ select kind, count(*)::int from ops.work_ledger where org_id = tests.id('firm_b') group by kind $$,
  $$ select null::text, null::int where false $$,
  'the other firm''s colour is a person''s, never OneJur''s'
);

select * from finish();
