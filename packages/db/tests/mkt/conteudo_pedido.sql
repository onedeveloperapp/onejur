-- A piece of the Conteúdo a person of the firm asks for in their own words (docs/PLANO.md F12; parity MK-082, MK-A08),
-- with two firms: asked only once the Conteúdo is set up, by any person of the firm, never in a support visit; the
-- words, the network, the format, the area and the day checked as the screen checks them; the piece in the queue with
-- OneJur writing it, on the record without the words; one piece a day; the board and the writing read the words and the
-- format; a pauta in another format refused and the one asked kept; the table's own rules; nothing crosses firms.
select plan(33);

select tests.two_firms();
select tests.keep('attendant_a', tests.person('atendente.pedido.a'));
select tests.member(tests.id('firm_a'), tests.id('attendant_a'), 'atendimento');
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('familia', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Família'));
select tests.keep('trabalho', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Trabalhista'));
select tests.keep('familia_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
select set_config('tests.day', (private.brasilia_today() + 3)::text, true);
select set_config('tests.d0', private.brasilia_today()::text, true);
select set_config('tests.d4', (private.brasilia_today() + 4)::text, true);
select set_config('tests.d5', (private.brasilia_today() + 5)::text, true);
select set_config('tests.d61', (private.brasilia_today() + 61)::text, true);

-- ---------- Only once the Conteúdo is set up ----------

select tests.sign_in(tests.id('attendant_a'));
select throws_ok($$ select api.content_piece_request('Um story sobre o intervalo para almoço.', 'Um story sobre o intervalo',
  null, 'instagram', null, current_setting('tests.day')::date) $$, '22023', 'content_not_set',
  'nobody asks for a piece before the Conteúdo is set up');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select api.content_settings_save(format('{"instagram": "@lima.advocacia", "linkedin": "https://www.linkedin.com/company/lima",
  "per_week": "3", "area_ids": ["%s"]}', tests.id('familia'))::jsonb);
select tests.sign_out();
delete from ops.jobs where kind = 'mkt.content_plan';

-- ---------- What a request is checked for ----------

select tests.sign_in(tests.id('attendant_a'));
select throws_ok($$ select api.content_piece_request('  Curto  ', 'Curto', null, 'instagram', null,
  current_setting('tests.day')::date) $$, '22023', 'asked_invalid', 'the words asked have ten letters at least');
select throws_ok($$ select api.content_piece_request(repeat('Palavra ', 130), 'Palavra', null, 'instagram', null,
  current_setting('tests.day')::date) $$, '22023', 'asked_invalid', 'and a thousand at most');
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', ' ', null, 'instagram',
  null, current_setting('tests.day')::date) $$, '22023', 'title_invalid', 'a piece has its title');
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', 'Guarda compartilhada',
  null, 'tiktok', null, current_setting('tests.day')::date) $$, '22023', 'network_invalid',
  'only a network the firm gave');
select throws_ok($$ select api.content_piece_request('Um story sobre a guarda compartilhada.', 'Guarda compartilhada',
  'story', 'linkedin', null, current_setting('tests.day')::date) $$, '22023', 'format_invalid',
  'a story goes only on Instagram');
select throws_ok($$ select api.content_piece_request('Um reel sobre a guarda compartilhada.', 'Guarda compartilhada',
  'reels', 'instagram', null, current_setting('tests.day')::date) $$, '22023', 'format_invalid',
  'and a reel waits for the video');
select throws_ok(format($$ select api.content_piece_request('Um post sobre horas extras.', 'Horas extras', null,
  'instagram', %L, current_setting('tests.day')::date) $$, tests.id('trabalho')), '22023', 'area_invalid',
  'only an area the Conteúdo reads');
select throws_ok(format($$ select api.content_piece_request('Um post sobre a guarda.', 'A guarda', null, 'instagram', %L,
  current_setting('tests.day')::date) $$, tests.id('familia_b')), '22023', 'area_invalid', 'never another firm''s area');
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', 'Guarda compartilhada',
  null, 'instagram', null, current_setting('tests.d0')::date) $$, '22023', 'day_invalid', 'from tomorrow on');
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', 'Guarda compartilhada',
  null, 'instagram', null, current_setting('tests.d61')::date) $$, '22023', 'day_invalid', 'up to 60 days ahead');

-- ---------- The piece asked for ----------

select tests.keep('asked', api.content_piece_request(E'  Um story sobre a guarda compartilhada.\n  Diga o que a lei garante  ',
  'Um story sobre a guarda compartilhada.', 'story', 'instagram', tests.id('familia'),
  current_setting('tests.day')::date));
select tests.sign_out();
select results_eq(
  format($$ select status, origin, title, request, requested_by, format_asked, format, ratio, network, area_id,
                   planned_on, work
            from mkt.content_pieces where id = %L $$, tests.id('asked')),
  format($$ values ('em_fila', 'pessoa', 'Um story sobre a guarda compartilhada.',
                    'Um story sobre a guarda compartilhada. Diga o que a lei garante', %L::uuid, 'story', 'story',
                    '9:16', 'instagram', %L::uuid, %L::date, 'write') $$,
         tests.id('attendant_a'), tests.id('familia'), current_setting('tests.day')),
  'the piece goes to the queue with the words on one line, who asked, the format, the area and the day');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.content_write' and key = tests.id('asked')::text),
  'and OneJur writes it now');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.content_requested'
                    and entity_id = tests.id('asked')::text and metadata ->> 'format' = 'story'
                    and metadata ->> 'network' = 'instagram' and metadata ->> 'day' = current_setting('tests.day'))
          and not exists (select 1 from ops.audit_events where action = 'mkt.content_requested'
                            and metadata::text like '%guarda%'),
  'on the record with the format, the network and the day, never the words');

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.content_piece_request('Outro post sobre a guarda compartilhada.', 'Outro post',
  null, 'instagram', null, current_setting('tests.day')::date) $$, '23505', 'day_taken', 'a day holds one piece');
select tests.keep('chosen', api.content_piece_request('Um post sobre a pensão alimentícia dos filhos.',
  'Um post sobre a pensão alimentícia dos filhos.', null, 'linkedin', null, current_setting('tests.d4')::date));
select tests.sign_out();
select results_eq(
  format($$ select format_asked is null, format, ratio, area_id is null from mkt.content_pieces where id = %L $$,
         tests.id('chosen')),
  $$ values (true, 'carrossel', '1:1', true) $$, 'with no format chosen, OneJur chooses, and no area is needed');

-- ---------- What the board and the writing read ----------

select tests.sign_in(tests.id('attendant_a'));
select results_eq(
  format($$ select p ->> 'request', p ->> 'format_asked', p ->> 'requested_by_name', (p ->> 'requested_at') is not null
            from jsonb_array_elements(api.content_board() -> 'pieces') p where p ->> 'id' = %L $$, tests.id('asked')),
  $$ values ('Um story sobre a guarda compartilhada. Diga o que a lei garante', 'story',
             (select display_name from core.profiles where id = tests.id('attendant_a')), true) $$,
  'the board gives the words asked, the format, who asked and when');
select ok((api.content_board() -> 'taken') @> to_jsonb(array[current_setting('tests.day'),
                                                             (current_setting('tests.d4')::date)::text]),
  'the days taken, for the next free one');
select is((select array_agg(a ->> 'id') from jsonb_array_elements(api.content_board() -> 'request_areas') a),
  array[tests.id('familia')::text], 'the areas a request may be of: the ones the Conteúdo reads');
select tests.sign_out();
select results_eq(
  format($$ select t ->> 'request', t ->> 'format_asked' from worker.content_write_target(%L) t $$, tests.id('asked')),
  $$ values ('Um story sobre a guarda compartilhada. Diga o que a lei garante', 'story') $$,
  'the writing reads the words and the format');
select throws_ok(format($$ select worker.content_written(%L, (select work_at from mkt.content_pieces where id = %L),
  '{"formato": "carrossel", "gancho": "Guarda compartilhada: o que a lei diz.", "legenda": "Uma legenda longa o bastante.",
    "slides": [{"role": "gancho", "title": "Guarda"}, {"role": "chamada", "title": "Salve"}],
    "check": {"version": "publicidade-v1", "findings": []}}'::jsonb) $$, tests.id('asked'), tests.id('asked')),
  '22023', 'output_invalid', 'a pauta in another format than the one asked is refused');
select isnt(worker.content_written(tests.id('asked'), (select work_at from mkt.content_pieces where id = tests.id('asked')),
  '{"formato": "story", "gancho": "Guarda compartilhada: o que a lei diz.", "tipo_gancho": "pergunta",
    "legenda": "A guarda compartilhada é a regra quando os dois podem cuidar.\nSalve para consultar.",
    "slides": [{"role": "gancho", "label": "GUARDA", "title": "Guarda dos filhos", "lines": [], "cards": [], "figure": null}],
    "check": {"version": "publicidade-v1", "findings": [], "swapped": [], "ai": {"pontos": []}}}'::jsonb),
  'stale', 'the story asked is kept');
select results_eq(
  format($$ select format, ratio, written_at is not null, format_asked from mkt.content_pieces where id = %L $$,
         tests.id('asked')),
  $$ values ('story', '9:16', true, 'story') $$, 'in its format, for every writing after it too');

-- ---------- Who may ask ----------

select tests.sign_in(tests.id('attendant_a'));
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', 'Guarda compartilhada',
  null, 'instagram', null, current_setting('tests.d5')::date) $$, '42501', 'not_in_visit', 'never in a support visit');
select set_config('app.visit', 'off', true);
select tests.sign_out();
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', 'Guarda compartilhada',
  null, 'instagram', null, current_setting('tests.d5')::date) $$, '42501', 'no_firm', 'nor by whoever is not of a firm');
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.content_piece_request('Um post sobre a guarda compartilhada.', 'Guarda compartilhada',
  null, 'instagram', null, current_setting('tests.d5')::date) $$, '22023', 'content_not_set',
  'another firm asks under its own Conteúdo, never the first firm''s');
select is(jsonb_array_length(api.content_board() -> 'pieces'), 0, 'and reads none of its pieces');
select is(jsonb_array_length(api.content_board() -> 'taken'), 0, 'nor its days');
select tests.sign_out();

-- ---------- The table's own rules ----------

select throws_ok(format($$ insert into mkt.content_pieces (org_id, origin, title, request)
                            values (%L, 'atendimento', 'Guarda', 'Um post sobre a guarda compartilhada.') $$,
                        tests.id('firm_a')), '23514', null, 'only a piece a person asked for has words asked');
select throws_ok(format($$ update mkt.content_pieces set request = ' Um post sobre a guarda.' where id = %L $$,
                        tests.id('asked')), '23514', null, 'kept on one trimmed line');
select throws_ok(format($$ update mkt.content_pieces set format_asked = 'story', network = 'linkedin' where id = %L $$,
                        tests.id('chosen')), '23514', null, 'and a story asked never on LinkedIn');
select throws_ok(format($$ update mkt.content_pieces set format_asked = 'post', request = null where id = %L $$,
                        tests.id('chosen')), '23514', null, 'a format asked comes with its words');
select is((select count(*)::int from mkt.content_pieces where org_id = tests.id('firm_b')), 0,
  'nothing of it reached the other firm');

select * from finish();
