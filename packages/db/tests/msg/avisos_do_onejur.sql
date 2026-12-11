-- The notices of OneJur to the firms and the platform's configuration (parity OP-025, OP-027, ID-069), with two firms:
-- only the operator writes a notice; every person of every firm reads it with the frame until they set it aside, once
-- and for themselves; one withdrawn, ended or still to start is read by nobody, nor any by a person in no firm; and
-- the operator alone changes the configuration, within the shape each key has, on the record.
select plan(27);

select tests.two_firms();
select tests.operator();
select tests.keep('alone', tests.person('sozinha'));

create temp table notice (id uuid);
grant select, insert on notice to public;

-- ---------- The operator writes ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(
  $$ select admin.save_announcement(null, 'Manutenção hoje', null, 'info', null, null, null) $$,
  '42501', null, 'a firm writes no notice'
);
select throws_ok($$ select * from msg.announcements $$, '42501', null, 'nor reads the table');
select is(
  (select announcements from api.my_frame()), '[]'::jsonb, 'with none written, the frame has none'
);
select tests.sign_out();

select tests.as_operator('aal1');
select throws_ok(
  $$ select admin.save_announcement(null, 'Manutenção hoje', null, 'info', null, null, null) $$,
  '42501', 'not_operator', 'nor an operator without the second factor'
);
select tests.sign_out();
select tests.as_operator();
insert into notice select admin.save_announcement(null, 'Manutenção no domingo', 'Das 2h às 3h o OneJur fica fora do ar.',
  'warning', '/settings/suporte', null, now() + interval '2 days');
select throws_ok(
  $$ select admin.save_announcement(null, 'Oi', null, 'info', null, null, null) $$,
  '22023', 'title_invalid', 'a title too short is refused'
);
select throws_ok(
  $$ select admin.save_announcement(null, 'Manutenção hoje', null, 'grave', null, null, null) $$,
  '22023', 'level_invalid', 'a level out of the three is refused'
);
select throws_ok(
  $$ select admin.save_announcement(null, 'Manutenção hoje', null, 'info', '//fora.exemplo', null, null) $$,
  '22023', 'link_invalid', 'a link that leaves the platform without https is refused'
);
select throws_ok(
  $$ select admin.save_announcement(null, 'Manutenção hoje', null, 'info', null, null, now() - interval '1 hour') $$,
  '22023', 'ends_invalid', 'an end already past is refused'
);
select lives_ok(
  $$ select admin.save_announcement(null, 'Ainda vem', null, 'info', null, now() + interval '1 day', null) $$,
  'a notice may wait for its day'
);
select results_eq(
  $$ select title, state, dismissed from admin.announcements() order by title $$,
  $$ values ('Ainda vem', 'waiting', 0), ('Manutenção no domingo', 'live', 0) $$,
  'the console says where each stands'
);
select tests.sign_out();

-- ---------- Every person reads it, until they set it aside ----------

select tests.sign_in(tests.id('person_a'));
select is(
  (select jsonb_path_query_array(announcements, '$[*].title') from api.my_frame()),
  '["Manutenção no domingo"]'::jsonb, 'a person of one firm reads the one in the air'
);
select lives_ok($$ select api.dismiss_announcement((select id from notice)) $$, 'sets it aside');
select lives_ok($$ select api.dismiss_announcement((select id from notice)) $$, 'twice, the same');
select is((select announcements from api.my_frame()), '[]'::jsonb, 'and reads it no more');
select throws_ok(
  $$ select * from msg.announcement_dismissals $$, '42501', null, 'who set it aside is nobody''s to read'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(
  (select jsonb_array_length(announcements) from api.my_frame()), 1, 'the other firm still reads it'
);
select tests.sign_out();
select tests.sign_in(tests.id('alone'));
select is((select announcements from api.my_frame()), '[]'::jsonb, 'a person in no firm reads none');
select throws_ok(
  $$ select api.dismiss_announcement((select id from notice)) $$, '42501', 'no_firm', 'nor sets one aside'
);
select tests.sign_out();

select tests.as_operator();
select is((select dismissed from admin.announcements() where title = 'Manutenção no domingo'), 1,
  'the console counts who set it aside');
select is(admin.withdraw_announcement((select id from notice)), 'withdrawn', 'the operator takes it off');
select throws_ok(
  $$ select admin.save_announcement((select id from notice), 'De volta', null, 'info', null, null, null) $$,
  '55000', 'announcement_withdrawn', 'one withdrawn is never corrected'
);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is((select announcements from api.my_frame()), '[]'::jsonb, 'and nobody reads it any more');
select tests.sign_out();

-- ---------- The configuration ----------

select tests.as_operator();
select is(admin.set_setting('invitation_days', '10'::jsonb), 'changed', 'the operator changes a number');
select throws_ok(
  $$ select admin.set_setting('invitation_days', '"dez"'::jsonb) $$,
  '22023', 'setting_invalid', 'never into another shape'
);
select throws_ok(
  $$ select admin.set_setting('nova_chave', '1'::jsonb) $$, 'P0002', 'setting_unknown', 'nor a key that is not there'
);
select throws_ok(
  $$ select admin.set_setting('ai_prices', '{}'::jsonb) $$, 'P0002', 'setting_unknown',
  'nor the prices of the AI, which have their own command'
);
select results_eq(
  $$ select value, updated_by_name is not null from admin.settings() where key = 'invitation_days' $$,
  $$ values ('10'::jsonb, true) $$,
  'and the console says who changed it'
);
select tests.sign_out();

select * from finish();
