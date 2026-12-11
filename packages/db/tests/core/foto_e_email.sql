-- The person's photo and address (docs/PLANO.md F1; parity ID-039), with two firms: the photo's file, who sets it, the
-- one it replaces taken back, the team and the frame that show it, leaving the firm, and the change of the address.
select plan(29);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'), 'advogado');

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select * from api.file_reserve('photo', 'foto.jpg', 'image/jpeg', 5000) $$, '22023', 'type_not_allowed',
  'the photo is a PNG: the browser cuts one of any image');
select throws_ok($$ select * from api.file_reserve('photo', 'foto.png', 'image/png', 393217) $$, '22023', 'too_large',
  'and of 384 KB at most');
select tests.keep('f1', (select file_id from api.file_reserve('photo', 'foto.png', 'image/png', 5000)));
select throws_ok(format('select api.set_my_photo(%L)', tests.id('f1')), '22023', 'file_not_sent',
  'a photo whose bytes never arrived is no photo');
select api.file_finish(tests.id('f1'));
select is(api.set_my_photo(tests.id('f1')), 'set', 'the person gives their photo');
select is(api.set_my_photo(tests.id('f1')), 'unchanged', 'the same one changes nothing');
select results_eq($$ select photo_file_id, photo_state from api.my_profile() $$,
  format($$ values (%L::uuid, 'reserved') $$, tests.id('f1')), 'Perfil reads it being measured');
select is((select person_photo from api.my_frame()), null, 'the frame shows it only once it is kept');
select is((select photo_file_id from api.my_team() where is_me), null, 'and so does the team');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.set_my_photo(%L)', tests.id('f1')), 'P0002', 'file_not_found',
  'nobody takes the photo a colleague sent');
select tests.sign_out();

select tests.as_worker();
select is(worker.file_measured(tests.id('f1'), repeat('ab', 32), 4321, 'image/png', null, null, 256, 256), 'stored',
  'a PNG of 256 by 256 is kept');
select tests.sign_out();

select tests.sign_in(tests.id('lawyer_a'));
select is((select person_photo from api.my_frame()), tests.id('f1'), 'kept, the frame shows it');
select tests.keep('f2', (select file_id from api.file_reserve('photo', 'outra.png', 'image/png', 5000)));
select api.file_finish(tests.id('f2'));
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((select photo_file_id from api.my_team() where user_id = tests.id('lawyer_a')), tests.id('f1'),
  'a colleague sees it in the team');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is_empty($$ select 1 from docs.files where purpose = 'photo' $$, 'the other firm reads no file of it');
select throws_ok(format('select api.set_my_photo(%L)', tests.id('f1')), 'P0002', 'file_not_found', 'nor takes it');
select is(api.remove_my_photo(), 'unchanged', 'a person with no photo takes none away');
select tests.sign_out();

select tests.as_worker();
select is(worker.file_measured(tests.id('f2'), repeat('cd', 32), 4321, 'image/png', null, null, 300, 256), 'rejected',
  'a larger one is rejected');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format('select api.set_my_photo(%L)', tests.id('f2')), '22023', 'file_rejected', 'and is no photo');
select tests.keep('f3', (select file_id from api.file_reserve('photo', 'nova.png', 'image/png', 5000)));
select api.file_finish(tests.id('f3'));
select tests.sign_out();
select tests.as_worker();
select worker.file_measured(tests.id('f3'), repeat('ef', 32), 4321, 'image/png', null, null, 200, 200);
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is(api.set_my_photo(tests.id('f3')), 'set', 'another photo takes its place');
select tests.sign_out();
select ok((select take_back_at <= now() from docs.files where id = tests.id('f1')), 'the one it replaced is taken back');
select tests.as_worker();
select is(worker.file_take_back(tests.id('f1')), 'taken_back', 'nothing holds it any more');
select is(worker.file_take_back(tests.id('f3')), 'not_due', 'the photo in use is not');
select tests.sign_out();

-- ---------- Leaving ----------

select tests.sign_in(tests.id('lawyer_a'));
select is(api.remove_my_photo(), 'removed', 'the person takes it away');
select is((select photo_file_id from api.my_profile()), null, 'and is their initials again');
select tests.keep('f4', (select file_id from api.file_reserve('photo', 'volta.png', 'image/png', 5000)));
select api.file_finish(tests.id('f4'));
select api.set_my_photo(tests.id('f4'));
select tests.sign_out();
select tests.as_worker();
select worker.file_measured(tests.id('f4'), repeat('0a', 32), 4321, 'image/png', null, null, 100, 100);
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select lives_ok($$ select api.leave_firm() $$, 'a person with a photo leaves the firm');
select tests.sign_out();
select ok((select take_back_at <= now() from docs.files where id = tests.id('f4')), 'and the photo goes with them');
select results_eq(
  $$ select action from ops.audit_events where actor_id = tests.id('lawyer_a') and action like 'core.photo%' order by id $$,
  $$ values ('core.photo_set'), ('core.photo_set'), ('core.photo_removed'), ('core.photo_set') $$,
  'each act on the record');

-- ---------- The address ----------

update auth.users set email_change = 'nova@exemplo.test' where id = tests.id('person_a');
select tests.sign_in(tests.id('person_a'));
select is((select email_pending from api.my_profile()), 'nova@exemplo.test', 'Perfil reads the address waiting');
select tests.sign_out();
update auth.users set email = 'nova@exemplo.test', email_change = '' where id = tests.id('person_a');
select tests.sign_in(tests.id('person_a'));
select results_eq($$ select email, email_pending from api.my_profile() $$, $$ values ('nova@exemplo.test', null::text) $$,
  'confirmed, it is the one the person signs in with');
select tests.sign_out();
select results_eq(
  $$ select org_id, actor_type, metadata::text from ops.audit_events where action = 'core.email_changed' $$,
  format($$ values (%L::uuid, 'system', '{}') $$, tests.id('firm_a')),
  'on the record, with neither address');

select * from finish();
