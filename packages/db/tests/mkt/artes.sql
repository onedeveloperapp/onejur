-- The Artes (docs/PLANO.md F12; parity MK-041, MK-044, MK-045, MK-047, MK-050 to MK-054), with two firms: a written
-- piece asked its art five days before its day, with the firm's brand as it is; the same asked again; a piece the Artes
-- do not draw; what the drawing reads; the files reserved and measured; the art drawn and the piece to the lawyer with
-- it; the theme chosen by who manages the firm and the piece drawn again, a slide that did not change keeping its
-- file and what no version keeps taken back; the approval with the art's version; what did not fit, shortened by
-- OneJur and then to the lawyer; a drawing that failed, asked again, and one that never came; a drawing that ends after
-- the piece moved on; asked now by a person; the board; the nets; nothing crosses firms.
select plan(83);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'));
select tests.keep('attendant_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('attendant_a'), 'atendimento');
insert into core.bar_registrations (user_id, uf, number) values (tests.id('lawyer_a'), 'GO', '38301');
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('area_a', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
insert into core.firm_brands (org_id, color, color_from) values (tests.id('firm_a'), '#1a2b3c', 'person');
select tests.sign_in(tests.id('person_a'));
select api.content_settings_save('{"instagram": "@lima.advocacia", "per_week": "3"}'::jsonb);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select api.content_settings_save('{"instagram": "@beta.advocacia", "per_week": "2"}'::jsonb);
select tests.sign_out();

-- Written pieces: a carousel of three slides, a post, a post of two slides (which the Artes do not draw), two posts
-- further ahead, and firm B's carousel.
insert into mkt.content_pieces (org_id, area_id, status, origin, title, network, format, ratio, planned_on, hook,
                                caption, slides, check_result, written_at) values
  (tests.id('firm_a'), tests.id('area_a'), 'em_fila', 'atendimento', 'Divórcio consensual', 'instagram', 'carrossel',
   '4:5', private.brasilia_today() + 4, 'Divórcio sem briga: é possível.',
   'O divórcio consensual pode ser feito em cartório.',
   '[{"role": "gancho", "label": "DIVÓRCIO", "title": "Sem briga", "lines": [], "cards": [], "figure": null},
     {"role": "ponto", "label": "CARTÓRIO", "title": "Com acordo", "lines": ["Sem filhos menores."], "cards": [], "figure": null},
     {"role": "chamada", "label": "SALVE", "title": "Guarde esta regra", "lines": [], "cards": [], "figure": null}]',
   '{"version": "publicidade-v1", "findings": []}', now()),
  (tests.id('firm_a'), tests.id('area_a'), 'em_fila', 'atendimento', 'Pensão alimentícia', 'instagram', 'post',
   '4:5', private.brasilia_today() + 5, 'Pensão em atraso: o que fazer.',
   'A pensão em atraso pode ser cobrada na Justiça.',
   '[{"role": "gancho", "label": "PENSÃO", "title": "Um título longo demais para caber em três linhas da arte", "lines": [], "cards": [], "figure": null}]',
   '{"version": "publicidade-v1", "findings": []}', now()),
  (tests.id('firm_a'), tests.id('area_a'), 'em_fila', 'atendimento', 'Guarda compartilhada', 'instagram', 'post',
   '4:5', private.brasilia_today() + 3, 'Guarda compartilhada: como é.',
   'A guarda compartilhada divide as decisões.',
   '[{"role": "gancho", "label": "GUARDA", "title": "Dividida", "lines": [], "cards": [], "figure": null},
     {"role": "chamada", "label": "SALVE", "title": "Guarde", "lines": [], "cards": [], "figure": null}]',
   '{"version": "publicidade-v1", "findings": []}', now()),
  (tests.id('firm_a'), tests.id('area_a'), 'em_fila', 'atendimento', 'Partilha de bens', 'instagram', 'post',
   '4:5', private.brasilia_today() + 2, 'Partilha de bens: o que entra.',
   'A partilha divide o que o casal construiu.',
   '[{"role": "gancho", "label": "PARTILHA", "title": "O que entra", "lines": [], "cards": [], "figure": null}]',
   '{"version": "publicidade-v1", "findings": []}', now()),
  (tests.id('firm_a'), tests.id('area_a'), 'em_fila', 'atendimento', 'União estável', 'instagram', 'post',
   '4:5', private.brasilia_today() + 12, 'União estável: como provar.',
   'A união estável se prova com documentos do casal.',
   '[{"role": "gancho", "label": "UNIÃO", "title": "Como provar", "lines": [], "cards": [], "figure": null}]',
   '{"version": "publicidade-v1", "findings": []}', now()),
  (tests.id('firm_b'), tests.id('area_b'), 'em_fila', 'atendimento', 'Inventário', 'instagram', 'carrossel',
   '4:5', private.brasilia_today() + 4, 'Inventário: por onde começar.',
   'O inventário pode ser feito em cartório quando todos concordam.',
   '[{"role": "gancho", "label": "INVENTÁRIO", "title": "Por onde começar", "lines": [], "cards": [], "figure": null},
     {"role": "chamada", "label": "SALVE", "title": "Guarde", "lines": [], "cards": [], "figure": null}]',
   '{"version": "publicidade-v1", "findings": []}', now());
select tests.keep('p1', (select id from mkt.content_pieces where title = 'Divórcio consensual'));
select tests.keep('p2', (select id from mkt.content_pieces where title = 'Pensão alimentícia'));
select tests.keep('p3', (select id from mkt.content_pieces where title = 'Guarda compartilhada'));
select tests.keep('p4', (select id from mkt.content_pieces where title = 'Partilha de bens'));
select tests.keep('p5', (select id from mkt.content_pieces where title = 'União estável'));
select tests.keep('pb', (select id from mkt.content_pieces where title = 'Inventário'));

-- ---------- Asked ----------

select is(worker.content_advance(tests.id('p1')), 'produzindo', 'five days before its day, OneJur draws its art');
select tests.keep('art1', (select id from mkt.content_arts where piece_id = tests.id('p1')));
select results_eq(
  $$ select version, state, format, ratio, color, theme_choice, logo_file_id is null, firm_name, asked_by is null
     from mkt.content_arts where id = tests.id('art1') $$,
  $$ values (1, 'pedida', 'carrossel', '4:5', '#1a2b3c', null::text, true, 'Escritório de Teste A', true) $$,
  'with the piece''s measure and the firm''s brand as they are now, asked by OneJur');
select results_eq(
  $$ select status, art_state, art_version, art_asked_at is not null from mkt.content_pieces where id = tests.id('p1') $$,
  $$ values ('produzindo', 'pedida', 1, true) $$, 'the piece waits for its art');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.art_draw' and key = tests.id('art1')::text)
          and exists (select 1 from ops.jobs j join mkt.content_arts a on a.id::text = j.key
                      where j.kind = 'mkt.art_timeout' and a.id = tests.id('art1')
                        and j.run_at = a.asked_at + interval '48 hours'),
  'the drawing is enqueued, and given up 48 hours later');
select ok(exists (select 1 from ops.attention where kind = 'mkt.peca_validacao' and org_id = tests.id('firm_a')) is false,
  'nothing waits for the lawyer while OneJur draws');
select is(private.art_ask(tests.id('p1'), null), 'produzindo', 'the same asked again');
select is((select count(*)::int from mkt.content_arts where piece_id = tests.id('p1')), 1, 'is the same version');
select is(private.art_ask(tests.id('p3'), null), 'em_validacao',
  'a post of two slides, which the Artes do not draw, goes to the lawyer with its texts');
select results_eq(
  $$ select p.art_state, (select count(*)::int from mkt.content_arts a where a.piece_id = p.id)
     from mkt.content_pieces p where p.id = tests.id('p3') $$,
  $$ values ('sem_arte', 0) $$, 'said as with no art');

-- ---------- What the drawing reads ----------

select results_eq(
  $$ select t ->> 'format', t ->> 'ratio', jsonb_array_length(t -> 'slides'), t ->> 'color', t ->> 'firm_name',
            jsonb_typeof(t -> 'logo'), t -> 'previous', (t ->> 'version')::int
     from worker.art_draw_target(tests.id('art1')) t $$,
  $$ values ('carrossel', '4:5', 3, '#1a2b3c', 'Escritório de Teste A', 'null', '[]'::jsonb, 1) $$,
  'the version asked, the brand with no logo, nothing drawn before');
select throws_ok($$ select * from worker.art_file_reserve(tests.id('art1'), 'Slide 1.jpg', 'image/jpeg', 1000) $$,
  '22023', 'file_invalid', 'a file''s name is the one OneJur makes of the title');
select throws_ok($$ select * from worker.art_file_reserve(tests.id('art1'), 'slide.jpg', 'text/html', 1000) $$,
  '22023', 'file_invalid', 'a JPEG, a PDF or a ZIP only');
select throws_ok($$ select * from worker.art_file_reserve(tests.id('art1'), 'slide.jpg', 'image/jpeg', 41943041) $$,
  '22023', 'file_invalid', 'of the purpose''s size');
select tests.keep('j1', (select file_id from worker.art_file_reserve(tests.id('art1'), 'divorcio-consensual-01.jpg',
  'image/jpeg', 120000)));
select tests.keep('j2', (select file_id from worker.art_file_reserve(tests.id('art1'), 'divorcio-consensual-02.jpg',
  'image/jpeg', 110000)));
select tests.keep('j3', (select file_id from worker.art_file_reserve(tests.id('art1'), 'divorcio-consensual-03.jpg',
  'image/jpeg', 100000)));
select tests.keep('pdf1', (select file_id from worker.art_file_reserve(tests.id('art1'), 'divorcio-consensual.pdf',
  'application/pdf', 300000)));
select tests.keep('zip1', (select file_id from worker.art_file_reserve(tests.id('art1'), 'divorcio-consensual.zip',
  'application/zip', 330000)));
select results_eq(
  $$ select purpose, state, org_id, path like 'org/' || org_id || '/content_art/%' from docs.files
     where id = tests.id('j1') $$,
  $$ values ('content_art', 'reserved', tests.id('firm_a'), true) $$,
  'reserved in the firm''s place, of the purpose of the art');
select ok(exists (select 1 from ops.jobs where kind = 'docs.expire_reservation' and key = tests.id('j1')::text),
  'forgotten if the drawing never ends');
select worker.file_measured(tests.id('j1'), repeat('a1', 32), 120000, 'image/jpeg', null, null, 1080, 1350);
select worker.file_measured(tests.id('j2'), repeat('a2', 32), 110000, 'image/jpeg', null, null, 1080, 1350);
select worker.file_measured(tests.id('j3'), repeat('a3', 32), 100000, 'image/jpeg', null, null, 1080, 1350);
select worker.file_measured(tests.id('pdf1'), repeat('a4', 32), 300000, 'application/pdf', 3);
select worker.file_measured(tests.id('zip1'), repeat('a5', 32), 330000, 'application/zip', null);
select is((select count(*)::int from docs.files where id in (tests.id('j1'), tests.id('j2'), tests.id('j3'),
           tests.id('pdf1'), tests.id('zip1')) and state = 'stored' and take_back_at is null), 5,
  'each measured and kept, never taken back by a clock');

-- ---------- Drawn ----------

select set_config('tests.files1', jsonb_build_array(
  jsonb_build_object('slide', 1, 'file_id', tests.id('j1'), 'width', 1080, 'height', 1350, 'bytes', 120000,
                     'hash', repeat('11', 32)),
  jsonb_build_object('slide', 2, 'file_id', tests.id('j2'), 'width', 1080, 'height', 1350, 'bytes', 110000,
                     'hash', repeat('12', 32)),
  jsonb_build_object('slide', 3, 'file_id', tests.id('j3'), 'width', 1080, 'height', 1350, 'bytes', 100000,
                     'hash', repeat('13', 32)))::text, true);
select throws_ok(format($$ select worker.art_drawn('%s', jsonb_build_object('outcome', 'pronta', 'theme', 'claro',
  'files', jsonb_path_query_array('%s'::jsonb, '$[0 to 1]'), 'pdf', '%s', 'zip', '%s'), null) $$,
  tests.id('art1'), current_setting('tests.files1'), tests.id('pdf1'), tests.id('zip1')),
  '22023', 'result_invalid', 'every slide drawn or none');
select throws_ok(format($$ select worker.art_drawn('%s', jsonb_build_object('outcome', 'pronta', 'theme', 'claro',
  'files', '%s'::jsonb), null) $$, tests.id('art1'), current_setting('tests.files1')),
  '22023', 'result_invalid', 'a carousel with its PDF and its ZIP');
select throws_ok(format($$ select worker.art_drawn('%s', jsonb_build_object('outcome', 'pronta', 'theme', 'azul',
  'files', '%s'::jsonb, 'pdf', '%s', 'zip', '%s'), null) $$,
  tests.id('art1'), current_setting('tests.files1'), tests.id('pdf1'), tests.id('zip1')),
  '22023', 'result_invalid', 'in a theme the Artes know');
select throws_ok(format($$ select worker.art_drawn('%s', jsonb_build_object('outcome', 'pronta', 'theme', 'claro',
  'files', '%s'::jsonb, 'pdf', '%s', 'zip', '%s'), null) $$,
  tests.id('art1'), current_setting('tests.files1'), tests.id('zip1'), tests.id('pdf1')),
  '22023', 'result_invalid', 'each file of its kind');
select is(worker.art_drawn(tests.id('art1'), jsonb_build_object('outcome', 'pronta', 'theme', 'claro',
  'files', current_setting('tests.files1')::jsonb, 'pdf', tests.id('pdf1'), 'zip', tests.id('zip1')),
  array[tests.id('j1'), tests.id('j2'), tests.id('j3'), tests.id('pdf1'), tests.id('zip1')]), 'pronta',
  'the art drawn');
select results_eq(
  $$ select state, theme, drawn_at is not null, pdf_file_id, zip_file_id,
            (select count(*)::int from mkt.content_art_files f where f.art_id = a.id)
     from mkt.content_arts a where id = tests.id('art1') $$,
  format($$ values ('pronta', 'claro', true, %L::uuid, %L::uuid, 3) $$, tests.id('pdf1'), tests.id('zip1')),
  'kept with its theme, a JPEG per slide, the PDF and the ZIP');
select results_eq(
  $$ select status, art_state from mkt.content_pieces where id = tests.id('p1') $$,
  $$ values ('em_validacao', 'pronta') $$, 'and the piece goes to the lawyer with it');
select ok(exists (select 1 from ops.work_ledger where kind = 'mkt.art_drawn' and subject_id = tests.id('p1')::text)
          and exists (select 1 from ops.attention where kind = 'mkt.peca_validacao' and org_id = tests.id('firm_a')),
  'on OneJur''s ledger, and the line for the lawyers opens');
select is((select count(*)::int from worker.art_file_reserve(tests.id('art1'), 'outro.jpg', 'image/jpeg', 1000)), 0,
  'nothing is reserved for an art already drawn');
select is(worker.art_drawn(tests.id('art1'), '{"outcome": "falhou", "problem": "renderer"}'::jsonb, null), 'stale',
  'a second answer for it is stale');
select is(private.art_ask(tests.id('p1'), null), 'em_validacao', 'the same texts already drawn stay with the lawyer');

-- ---------- The theme ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.content_art_theme_save('escuro') $$, '42501', 'not_allowed',
  'a lawyer does not choose the theme');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.content_art_theme_save('azul') $$, '22023', 'theme_invalid', 'a theme the Artes know');
select is(api.content_art_theme_save('escuro', tests.id('p1')), 'set', 'who manages the firm chooses it');
select is(api.content_art_theme_save('escuro', tests.id('p1')), 'unchanged', 'the same changes nothing');
select tests.sign_out();
select results_eq(
  $$ select s.art_theme, p.status, p.art_version, a.state, a.theme_choice, a.asked_by
     from mkt.settings s, mkt.content_pieces p join mkt.content_arts a on a.piece_id = p.id and a.version = 2
     where s.org_id = tests.id('firm_a') and p.id = tests.id('p1') $$,
  $$ values ('escuro', 'produzindo', 2, 'pedida', 'escuro', tests.id('person_a')) $$,
  'kept for the firm, and the piece in front of them drawn again in it');
select ok((select state = 'pronta' from mkt.content_arts where id = tests.id('art1')),
  'the version drawn stays until the new one is drawn');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.content_art_theme_saved'
                    and org_id = tests.id('firm_a') and metadata ->> 'theme' = 'escuro'), 'on the record');
select tests.keep('art2', (select id from mkt.content_arts where piece_id = tests.id('p1') and version = 2));
select is(jsonb_array_length(worker.art_draw_target(tests.id('art2')) -> 'previous'), 3,
  'the drawing reads the slides drawn before, by their fingerprint');

-- Drawn again: the first two slides did not change and keep their files; the third, the PDF and the ZIP are new.
select tests.keep('j3b', (select file_id from worker.art_file_reserve(tests.id('art2'), 'divorcio-consensual-03.jpg',
  'image/jpeg', 90000)));
select tests.keep('pdf2', (select file_id from worker.art_file_reserve(tests.id('art2'), 'divorcio-consensual.pdf',
  'application/pdf', 280000)));
select tests.keep('zip2', (select file_id from worker.art_file_reserve(tests.id('art2'), 'divorcio-consensual.zip',
  'application/zip', 310000)));
select worker.file_measured(tests.id('j3b'), repeat('b3', 32), 90000, 'image/jpeg', null, null, 1080, 1350);
select worker.file_measured(tests.id('pdf2'), repeat('b4', 32), 280000, 'application/pdf', 3);
select worker.file_measured(tests.id('zip2'), repeat('b5', 32), 310000, 'application/zip', null);
select is(worker.art_drawn(tests.id('art2'), jsonb_build_object('outcome', 'pronta', 'theme', 'escuro',
  'files', jsonb_build_array(
    jsonb_build_object('slide', 1, 'file_id', tests.id('j1'), 'width', 1080, 'height', 1350, 'bytes', 120000,
                       'hash', repeat('11', 32)),
    jsonb_build_object('slide', 2, 'file_id', tests.id('j2'), 'width', 1080, 'height', 1350, 'bytes', 110000,
                       'hash', repeat('12', 32)),
    jsonb_build_object('slide', 3, 'file_id', tests.id('j3b'), 'width', 1080, 'height', 1350, 'bytes', 90000,
                       'hash', repeat('23', 32))),
  'pdf', tests.id('pdf2'), 'zip', tests.id('zip2')),
  array[tests.id('j3b'), tests.id('pdf2'), tests.id('zip2')]), 'pronta', 'drawn again');
select results_eq(
  $$ select state, pdf_file_id is null, (select count(*)::int from mkt.content_art_files f where f.art_id = a.id)
     from mkt.content_arts a where id = tests.id('art1') $$,
  $$ values ('substituida', true, 0) $$, 'the version before gives its place');
select ok((select bool_and(take_back_at is null) from docs.files where id in (tests.id('j1'), tests.id('j2')))
          and (select bool_and(take_back_at is not null) from docs.files
               where id in (tests.id('j3'), tests.id('pdf1'), tests.id('zip1')))
          and (select count(*) = 3 from ops.jobs where kind = 'docs.take_back_upload'
               and key in (tests.id('j3')::text, tests.id('pdf1')::text, tests.id('zip1')::text)),
  'a slide that did not change keeps its file, and what no version keeps goes back');

-- ---------- The approval keeps the art's version ----------

select set_config('tests.hash1', (select private.content_hash(hook, caption, slides) from mkt.content_pieces
                                  where id = tests.id('p1')), true);
select tests.sign_in(tests.id('lawyer_a'));
select lives_ok(format($$ select api.content_piece_approve('%s', '%s') $$, tests.id('p1'),
  current_setting('tests.hash1')), 'a lawyer approves the piece with its art');
select tests.sign_out();
select results_eq(
  $$ select status, approved_art_version from mkt.content_pieces where id = tests.id('p1') $$,
  $$ values ('aguardando', 2) $$, 'the version of the art approved');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.content_piece_approved'
                    and entity_id = tests.id('p1')::text and metadata ->> 'art_version' = '2'), 'on the record');
select tests.sign_in(tests.id('person_a'));
select is(api.content_art_theme_save('marca', tests.id('p1')), 'set', 'a theme chosen later');
select tests.sign_out();
select is((select count(*)::int from mkt.content_arts where piece_id = tests.id('p1')), 2,
  'never draws again a piece already approved');

-- ---------- What did not fit ----------

select is(worker.content_advance(tests.id('p2')), 'produzindo', 'a post goes to its art');
select tests.keep('art2_1', (select id from mkt.content_arts where piece_id = tests.id('p2')));
select is((select theme_choice from mkt.content_arts where id = tests.id('art2_1')), 'marca',
  'in the theme the firm chose');
select throws_ok(format($$ select worker.art_drawn('%s', '{"outcome": "nao_coube", "theme": "claro",
  "over": [{"index": 2, "reason": "titulo_linhas"}]}'::jsonb, null) $$, tests.id('art2_1')),
  '22023', 'result_invalid', 'what did not fit names a slide of the piece');
select throws_ok(format($$ select worker.art_drawn('%s', '{"outcome": "nao_coube", "theme": "claro",
  "over": [{"index": 1, "reason": "grande"}]}'::jsonb, null) $$, tests.id('art2_1')),
  '22023', 'result_invalid', 'and a reason the Artes know');
select is(worker.art_drawn(tests.id('art2_1'), '{"outcome": "nao_coube", "theme": "claro",
  "over": [{"index": 1, "reason": "titulo_linhas", "code": "title_lines"}]}'::jsonb, null), 'shorten',
  'the title did not fit in three lines: OneJur shortens it');
select results_eq(
  $$ select p.status, p.art_state, p.art_rounds, p.work, p.shorten -> 0 ->> 'reason', a.state
     from mkt.content_pieces p join mkt.content_arts a on a.id = tests.id('art2_1') where p.id = tests.id('p2') $$,
  $$ values ('produzindo', 'nao_coube', 1, 'shorten', 'titulo_linhas', 'nao_coube') $$,
  'the first of its rounds, with what did not fit');
select ok(exists (select 1 from ops.jobs where kind = 'mkt.content_rewrite' and key = tests.id('p2')::text),
  'in the writing''s lane');
select is(worker.content_written(tests.id('p2'), (select work_at from mkt.content_pieces where id = tests.id('p2')),
  '{"formato": "post", "gancho": "Pensão em atraso: o que fazer.", "legenda": "A pensão em atraso pode ser cobrada na Justiça.",
    "slides": [{"role": "gancho", "label": "PENSÃO", "title": "Pensão atrasada", "lines": [], "cards": [], "figure": null}],
    "check": {"version": "publicidade-v1", "findings": []}}'::jsonb), 'produzindo', 'shortened, it is drawn again');
select results_eq(
  $$ select version, state from mkt.content_arts where piece_id = tests.id('p2') order by version $$,
  $$ values (1, 'nao_coube'), (2, 'pedida') $$, 'as a new version');
select ok(exists (select 1 from ops.work_ledger where kind = 'mkt.pauta_shortened' and subject_id = tests.id('p2')::text),
  'the shortening on OneJur''s ledger');
update mkt.content_pieces set art_rounds = 3 where id = tests.id('p2');
select is(worker.art_drawn((select id from mkt.content_arts where piece_id = tests.id('p2') and version = 2),
  '{"outcome": "nao_coube", "theme": "claro", "over": [{"index": 1, "reason": "letra_pequena"}]}'::jsonb, null),
  'nao_coube', 'its rounds spent');
select results_eq(
  $$ select status, art_state, work from mkt.content_pieces where id = tests.id('p2') $$,
  $$ values ('em_validacao', 'nao_coube', null::text) $$, 'it goes to the lawyer with what did not fit');

-- ---------- Failed, asked again, and never drawn ----------

select is(worker.content_advance(tests.id('p4')), 'produzindo', 'another post goes to its art');
select throws_ok(format($$ select worker.art_drawn('%s', '{"outcome": "falhou", "problem": "x"}'::jsonb, null) $$,
  (select id from mkt.content_arts where piece_id = tests.id('p4'))), '22023', 'result_invalid',
  'a failure says why');
select is(worker.art_drawn((select id from mkt.content_arts where piece_id = tests.id('p4')),
  '{"outcome": "falhou", "problem": "renderer"}'::jsonb, null), 'falhou', 'OneJur could not draw it');
select results_eq(
  $$ select p.status, p.art_state, a.problem from mkt.content_pieces p
     join mkt.content_arts a on a.piece_id = p.id where p.id = tests.id('p4') $$,
  $$ values ('em_validacao', 'falhou', 'renderer') $$, 'it goes to the lawyer with its texts');
select tests.sign_in(tests.id('lawyer_a'));
select is(api.content_art_ask(tests.id('p4')), 'produzindo', 'a person asks its art again');
select tests.sign_out();
select results_eq(
  $$ select version, state, asked_by from mkt.content_arts where piece_id = tests.id('p4') order by version $$,
  $$ values (1, 'falhou', null::uuid), (2, 'pedida', tests.id('lawyer_a')) $$, 'a new version, asked by them');
select ok(exists (select 1 from ops.audit_events where action = 'mkt.content_art_asked'
                    and entity_id = tests.id('p4')::text and metadata ->> 'from' = 'em_validacao'), 'on the record');
select tests.keep('art4_2', (select id from mkt.content_arts where piece_id = tests.id('p4') and version = 2));
select is(worker.art_timeout(tests.id('art4_2')), 'not_due', 'given up only after its hours');
update mkt.content_arts set asked_at = now() - interval '49 hours' where id = tests.id('art4_2');
select is(worker.art_timeout(tests.id('art4_2')), 'falhou', 'never drawn, OneJur gives it up');
select results_eq(
  $$ select p.status, p.art_state, a.problem from mkt.content_pieces p
     join mkt.content_arts a on a.id = tests.id('art4_2') where p.id = tests.id('p4') $$,
  $$ values ('em_validacao', 'falhou', 'timeout') $$, 'and the piece goes to the lawyer');

-- ---------- Asked now, and a drawing that ends after the piece moved on ----------

select tests.sign_in(tests.id('attendant_a'));
select throws_ok(format($$ select api.content_art_ask('%s') $$, tests.id('p1')), '22023', 'piece_not_ready',
  'a piece approved is not drawn again');
select is(api.content_art_ask(tests.id('p5')), 'produzindo', 'any person of the firm asks the art now');
select tests.sign_out();
select tests.keep('art5', (select id from mkt.content_arts where piece_id = tests.id('p5')));
select tests.keep('j5', (select file_id from worker.art_file_reserve(tests.id('art5'), 'uniao-estavel.jpg',
  'image/jpeg', 80000)));
select worker.file_measured(tests.id('j5'), repeat('c1', 32), 80000, 'image/jpeg', null, null, 1080, 1350);
select tests.sign_in(tests.id('attendant_a'));
select api.content_piece_change(tests.id('p5'), 'Fale também da escritura.');
select tests.sign_out();
select is((select state from mkt.content_arts where id = tests.id('art5')), 'substituida',
  'a change gives up the art it waited for');
select is(worker.art_draw_target(tests.id('art5')), null, 'nothing is drawn of it');
select is(worker.art_drawn(tests.id('art5'), jsonb_build_object('outcome', 'pronta', 'theme', 'claro',
  'files', jsonb_build_array(jsonb_build_object('slide', 1, 'file_id', tests.id('j5'), 'width', 1080,
    'height', 1350, 'bytes', 80000, 'hash', repeat('51', 32)))), array[tests.id('j5')]), 'stale',
  'a drawing that ends after it is stale');
select ok((select take_back_at is not null from docs.files where id = tests.id('j5')), 'and its files go back');

-- ---------- The board ----------

select tests.sign_in(tests.id('lawyer_a'));
select results_eq(
  $$ select b -> 'brand' ->> 'color', b -> 'brand' ->> 'theme', (b -> 'brand' ->> 'may_theme')::boolean,
            b -> 'brand' ->> 'firm_name', (b -> 'did' ->> 'drawn')::int
     from api.content_board() b $$,
  $$ values ('#1a2b3c', 'marca', false, 'Escritório de Teste A', 2) $$,
  'the brand as the Artes draw it, never chosen by a lawyer, and the arts OneJur drew');
select results_eq(
  $$ select (p -> 'art' ->> 'version')::int, p -> 'art' ->> 'state', jsonb_array_length(p -> 'art' -> 'files'),
            (p -> 'art' ->> 'pdf_file_id')::uuid, (p ->> 'approved_art_version')::int
     from jsonb_array_elements(api.content_board() -> 'pieces') p where p ->> 'id' = tests.id('p1')::text $$,
  format($$ values (2, 'pronta', 3, %L::uuid, 2) $$, tests.id('pdf2')),
  'each piece with its art: the version, its files and the one approved');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is((api.content_board() -> 'brand' ->> 'may_theme')::boolean, true, 'who manages the firm chooses it');
select tests.sign_out();

-- ---------- Nothing crosses firms ----------

select is(worker.content_advance(tests.id('pb')), 'produzindo', 'firm B''s piece goes to its own art');
select results_eq(
  $$ select org_id, color, firm_name from mkt.content_arts where piece_id = tests.id('pb') $$,
  $$ values (tests.id('firm_b'), null::text, 'Escritório de Teste B') $$, 'with its own brand');
select tests.sign_in(tests.id('person_b'));
select throws_ok(format($$ select api.content_art_ask('%s') $$, tests.id('p5')), 'P0002', 'piece_not_found',
  'firm B asks nothing of firm A''s pieces');
select is(api.content_art_theme_save('claro', tests.id('p2')), 'set', 'its theme is its own');
select ok(not exists (select 1 from jsonb_array_elements(api.content_board() -> 'pieces') p
                      where p ->> 'id' = tests.id('p1')::text) and api.content_board() -> 'brand' ->> 'theme' = 'claro',
  'and its board reads nothing of firm A');
select tests.sign_out();
select is((select count(*)::int from mkt.content_arts where piece_id = tests.id('p2')), 2,
  'firm A''s piece was never drawn again by firm B''s theme');

-- ---------- The nets ----------

delete from ops.jobs where kind in ('mkt.art_draw', 'mkt.art_timeout');
select is(worker.reconcile_art_draw(), 1, 'an art asked with no drawing gets one');
select is(worker.reconcile_art_timeout(), 1, 'and its clock');
select is(worker.reconcile_art_draw() + worker.reconcile_art_timeout(), 0, 'once');

select * from finish();
