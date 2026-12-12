-- The team's rooms (docs/PLANO.md F4; parity AT-055), with two firms: who manages or a sócio creates a room and chooses
-- who is in; only who is in reads and writes; an @ tells the person cited; each person has their own last reading;
-- an archived room keeps its messages and takes no new ones; whoever leaves the firm leaves its rooms; nothing crosses
-- firms.
select plan(17);

select tests.two_firms();
select tests.keep('person_c', tests.person('pessoa.c'));
select tests.member(tests.id('firm_a'), tests.id('person_c'), 'advogado');
select tests.keep('person_d', tests.person('pessoa.d'));
select tests.member(tests.id('firm_a'), tests.id('person_d'), 'atendimento');

select tests.sign_in(tests.id('person_c'));
select throws_ok($$ select api.room_save(null, 'Prazos', null) $$, '42501', 'not_allowed',
  'a lawyer who does not manage the firm creates no room');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.room_save(null, 'P', null) $$, '22023', 'room_name_invalid', 'a room has a name');
select tests.keep('room', api.room_save(null, 'Prazos da semana', array[tests.id('person_c'), tests.id('person_b')]));
select results_eq($$ select user_id from msg.team_room_members where room_id = tests.id('room') order by user_id $$,
  $$ select unnest(array[tests.id('person_a'), tests.id('person_c')]) order by 1 $$,
  'only people of the firm are in, and who created it');
select isnt(api.room_post(tests.id('room'), 'Revisem os prazos de hoje.', array[tests.id('person_c')]), null,
  'who is in writes');
select tests.sign_out();
select is((select count(*)::int from msg.notifications where user_id = tests.id('person_c')
           and message_key = 'atendimento.bell_room'), 1, 'the person cited is told');

select tests.sign_in(tests.id('person_c'));
select is((api.rooms_view(null) #>> '{rooms,0,waiting}')::int, 1, 'what waits for the person is counted');
select is(api.room_read(tests.id('room')), true, 'opening it reads it');
select is((api.rooms_view(null) #>> '{rooms,0,waiting}')::int, 0, 'and nothing waits any more');
select is(jsonb_array_length(api.rooms_view(tests.id('room')) #> '{room,messages}'), 1, 'the room shows its messages');
select tests.sign_out();

select tests.sign_in(tests.id('person_d'));
select is(jsonb_array_length(api.rooms_view(null) -> 'rooms'), 0, 'who is not in does not see it');
select throws_ok(format('select api.room_post(%L, %L, null)', tests.id('room'), 'Oi'), 'P0002', 'room_not_found',
  'nor writes in it');
select is(api.rooms_view(tests.id('room')) -> 'room', 'null'::jsonb, 'nor reads it');
select tests.sign_out();

select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.room_archive(%L, true, null)', tests.id('room')), '22023', 'reason_required',
  'archiving says why');
select is(api.room_archive(tests.id('room'), true, 'A semana acabou.'), true, 'a room is archived');
select throws_ok(format('select api.room_post(%L, %L, null)', tests.id('room'), 'Mais uma'), '22023', 'room_archived',
  'and takes no new messages');
select tests.sign_out();

delete from core.memberships where user_id = tests.id('person_c') and org_id = tests.id('firm_a');
select is((select count(*)::int from msg.team_room_members where user_id = tests.id('person_c')), 0,
  'whoever leaves the firm leaves its rooms');

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.rooms_view(null) -> 'rooms'), 0, 'another firm sees none of its rooms');
select tests.sign_out();
