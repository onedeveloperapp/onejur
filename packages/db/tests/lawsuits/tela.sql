-- The batch on the court's screen (docs/PLANO.md F6, pronto 3; parity TB-088 to TB-097), with two firms: a batch for
-- OneJur's browser needs the lawyer's court login; the browser takes it under a number; while OneJur learns the system
-- nothing is sent before the lawyer confirms the summary held; a filing is sent once; the receipt files the lawsuit and
-- the path followed becomes the system's trusted one; an answer not read stops the batch and waits for the lawyer;
-- nothing crosses firms.
select plan(17);

select tests.two_firms();
insert into core.firm_areas (org_id, name, source) values (tests.id('firm_a'), 'Consumidor', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_a', (api.open_case(tests.id('area_a'),
  '{"full_name": "Maria da Silva Teste", "cpf": "12345678909"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
delete from ref.screen_maps where system_key = 'projudi-tjgo';
insert into filing.firm_settings (org_id, ways, decided_by, decided_at)
values (tests.id('firm_a'), array['browser', 'hand'], tests.id('person_a'), now());
insert into filing.lawyer_ways (user_id, org_id, system_key, way)
values (tests.id('person_a'), tests.id('firm_a'), 'TJGO:projudi', 'browser');

create function pg_temp.lawsuit(p_seq int) returns uuid language plpgsql as $$
declare
  l uuid;
  f uuid;
  k uuid;
begin
  insert into lawsuits.lawsuits (org_id, case_id, court, kind, comarca, origin, status, confirmed_at)
  values (tests.id('firm_a'), tests.id('case_a'), 'TJGO', 'juizado', 'Anápolis', 'plan', 'planned', now()) returning id into l;
  insert into lawsuits.lawyers (lawsuit_id, org_id, user_id) values (l, tests.id('firm_a'), tests.id('person_a'));
  insert into docs.files (org_id, bucket, path, purpose, name, mime, bytes, sha256, state, pages, measured_at, finished_at)
  select tests.id('firm_a'), 'firm-files', 'org/' || tests.id('firm_a') || '/filing_package/' || g, 'filing_package',
         'peticao.pdf', 'application/pdf', 100, repeat('e', 64), 'stored', 1, now(), now()
  from gen_random_uuid() g returning id into f;
  insert into filing.packages (org_id, lawsuit_id, case_id, system, status, built_for, built_at, hold_rule)
  values (tests.id('firm_a'), l, tests.id('case_a'), 'projudi', 'built', private.lawsuit_fingerprint(l), now(),
          'protocolo-segura-v1') returning id into k;
  insert into filing.package_items (package_id, org_id, position, kind, label, name, source_key, file_id, bytes)
  values (k, tests.id('firm_a'), 1, 'petition', 'Petição inicial', 'peticao.pdf', 'piece:' || p_seq, f, 100);
  return k;
end
$$;
select tests.keep('pkg', pg_temp.lawsuit(1));
select tests.keep('lawsuit', (select lawsuit_id from filing.packages where id = tests.id('pkg')));

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.batch_approve('TJGO', 'projudi', array[tests.id('pkg')]) $$, '22023',
  'court_login_missing', 'a batch for the browser needs the lawyer''s court login there');
select tests.sign_out();
insert into core.connections (org_id, provider, label, status, custody, owner_id)
values (tests.id('firm_a'), 'court.tjgo.projudi', 'TJGO projudi', 'connected', 'court_login', tests.id('person_a'))
returning tests.keep('login', id);
select tests.sign_in(tests.id('person_a'));
select tests.keep('batch', api.batch_approve('TJGO', 'projudi', array[tests.id('pkg')]));
select tests.sign_out();
select is((select count(*)::int from ops.jobs where kind = 'filing.browser_batch' and key = tests.id('batch')::text), 1,
  'the browser is asked to file it');

select is((worker.screen_batch_start(tests.id('batch'), 'browser') ->> 'claim')::int, 1, 'the browser takes it under a number');
select is(worker.screen_batch_start(tests.id('batch'), 'browser'), null, 'and no other runner takes it meanwhile');
select ok((worker.screen_batch_start(tests.id('batch'), 'browser') is null)
  and (select connection_id from (select worker.screen_batch_next(tests.id('batch'), 1) ->> 'id' as connection_id) x)
      is not null, 'the next lawsuit is handed to its runner');
select tests.keep('sub', (select id from filing.submissions where batch_id = tests.id('batch')));
select is(worker.screen_batch_next(tests.id('batch'), 2), null, 'a runner that lost its number gets nothing');
select is(worker.screen_to_send(tests.id('sub')) ->> 'court', 'TJGO', 'with what the robot types');

select is(worker.screen_submission_sending(tests.id('sub'), 1) ->> 'code', 'awaits_confirmation',
  'while OneJur learns the system nothing is sent before the lawyer''s word');
select is(worker.screen_submission_hold(tests.id('sub'), 1, null) ->> 'code', 'confirming', 'the summary is held');
select is((select waiting_for from filing.batches where id = tests.id('batch')), 'confirmation',
  'and the batch waits for its lawyer');

select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.submission_confirm(tests.id('sub')) $$, 'P0002', 'submission_not_found',
  'another firm confirms nothing');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.submission_confirm(tests.id('sub')) $$, 'the lawyer confirms the summary');
select tests.sign_out();

select is(worker.screen_submission_sending(tests.id('sub'), 1) ->> 'code', 'sending', 'then it is marked as going');
select is(worker.screen_path_save(tests.id('sub'), 1, '[{"step": 1}]'::jsonb), true, 'the path learned is kept');
select is(worker.screen_submission_result(tests.id('sub'), 1, 'filed', '0000001-47.2099.8.09.0001', null, null), 'filed',
  'the receipt files the lawsuit');
select results_eq($$ select status, cnj from lawsuits.lawsuits where id = tests.id('lawsuit') $$,
  $$ values ('filed', '00000014720998090001') $$, 'with the court''s number');
select is((select status from ref.screen_maps where system_key = 'projudi-tjgo'), 'trusted',
  'and the path the lawyer confirmed becomes the system''s trusted one');

select * from finish();
