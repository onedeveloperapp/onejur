-- How each lawyer meets clients (docs/PLANO.md F4; parity AT-032, AT-057), with two firms: a lawyer sets their own
-- hours, never another's, and who manages the firm sets anybody's; a person who is no lawyer has none; the hours are
-- checked (the times, a span shorter than a meeting, spans that overlap, a video room's link); the free times come from
-- the hours, stepped by the meeting and its gap, from the moment asked, less what is busy; nothing crosses firms.
select plan(14);

select tests.two_firms();
select tests.keep('lawyer', tests.person('advogado.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer'), 'advogado');
select tests.keep('staff', tests.person('atendimento.a'));
select tests.member(tests.id('firm_a'), tests.id('staff'), 'atendimento');

select tests.sign_in(tests.id('lawyer'));
select throws_ok(format('select api.meeting_hours_save(%L, %L)', tests.id('person_a'), '{"horarios": []}'),
  '42501', 'not_allowed', 'a lawyer sets their own hours, never another''s');
select throws_ok(format('select api.meeting_hours_save(%L, %L)', tests.id('staff'), '{"horarios": []}'),
  'P0002', 'lawyer_not_found', 'a person who is no lawyer has no hours');
select throws_ok(format('select api.meeting_hours_save(%L, %L)', tests.id('lawyer'),
  '{"minutos": 30, "horarios": [{"dia": 1, "de": "09:00", "ate": "09:20"}]}'), '22023', 'meeting_hours_invalid',
  'a span shorter than a meeting is refused');
select throws_ok(format('select api.meeting_hours_save(%L, %L)', tests.id('lawyer'),
  '{"horarios": [{"dia": 1, "de": "09:00", "ate": "12:00"}, {"dia": 1, "de": "11:00", "ate": "13:00"}]}'),
  '22023', 'meeting_hours_overlap', 'spans of a day never overlap');
select throws_ok(format('select api.meeting_hours_save(%L, %L)', tests.id('lawyer'), '{"forma": "video", "horarios": []}'),
  '22023', 'video_link_invalid', 'a video room needs its link');
select is(api.meeting_hours_save(tests.id('lawyer'), '{"minutos": 30, "intervalo": 15, "forma": "call",
  "horarios": [{"dia": 1, "de": "09:00", "ate": "10:30"}, {"dia": 3, "de": "14:00", "ate": "15:00"}]}'::jsonb), 2,
  'a lawyer sets their hours');
select results_eq($$ select (x ->> 'minutes')::int, (x ->> 'gap')::int, jsonb_array_length(x -> 'hours')
                     from jsonb_array_elements(api.meeting_hours_view() -> 'lawyers') x
                     where (x ->> 'user_id')::uuid = tests.id('lawyer') $$,
  $$ values (30, 15, 2) $$, 'and reads them on the page');
select is(jsonb_array_length(api.meeting_hours_view() -> 'lawyers'), 2, 'every sócio and advogado is listed');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.meeting_hours_save(tests.id('lawyer'), '{"minutos": 30, "intervalo": 15,
  "horarios": [{"dia": 1, "de": "09:00", "ate": "10:30"}, {"dia": 3, "de": "14:00", "ate": "15:00"}]}'::jsonb), 2,
  'who manages the firm sets anybody''s');
select tests.sign_out();

-- ---------- The free times ----------

-- 2099-06-01 is a Monday.
select results_eq(format($q$ select to_char(starts at time zone 'America/Sao_Paulo', 'Dy HH24:MI')
                             from private.meeting_free_slots(%L, %L, '2099-06-01 00:00-03', 5) $q$,
                         tests.id('firm_a'), tests.id('lawyer')),
  $$ values ('Mon 09:00'), ('Mon 09:45'), ('Wed 14:00'), ('Mon 09:00'), ('Mon 09:45') $$,
  'the free times step by the meeting and its gap, in the weekly hours');
select is((select count(*)::int from private.meeting_free_slots(tests.id('firm_a'), tests.id('lawyer'),
  '2099-06-01 09:10-03', 1)), 1, 'from the moment asked on');
select is((select to_char(starts at time zone 'America/Sao_Paulo', 'Dy HH24:MI')
           from private.meeting_free_slots(tests.id('firm_a'), tests.id('lawyer'), '2099-06-01 09:10-03', 1)),
  'Mon 09:45', 'a time already begun is not offered');
select is((select to_char(starts at time zone 'America/Sao_Paulo', 'Dy HH24:MI')
           from private.meeting_free_slots(tests.id('firm_a'), tests.id('lawyer'), '2099-06-01 00:00-03', 1,
             array[tstzrange('2099-06-01 09:00-03', '2099-06-01 10:00-03')])),
  'Wed 14:00', 'what is busy is not offered');

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is(jsonb_array_length(api.meeting_hours_view() -> 'lawyers'), 1, 'another firm lists its own lawyers');
select tests.sign_out();

select * from finish();
