-- The firm's site (docs/PLANO.md F12; parity MK-055 to MK-066), with two firms: who publishes asks it built, never a
-- lawyer nor in a support visit; its label on the platform's domain; each partner and lawyer asked once whether they
-- appear, and their own yes or no; the map OneJur draws and the pages it writes, stale or failed; a person's head of a
-- page, an area's page hidden, a rewrite asked; the publication, refused without the platform's domain, while a page is
-- owed or the OAB's rule finds something; the build kept as one file; the names the edge may answer for; the
-- take-down; the subjects asked and the articles a lawyer signs by the fingerprint; the firm's own domain read, live
-- and its e-mail changed; a reading of a site; the facts the site shows; the lines of attention; the nets; nothing
-- crosses firms.
select plan(107);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'));
select tests.keep('attendant_a', tests.person('atendente.a'));
select tests.member(tests.id('firm_a'), tests.id('attendant_a'), 'atendimento');
insert into core.bar_registrations (user_id, uf, number) values (tests.id('lawyer_a'), 'GO', '38301');
update core.profiles set display_name = 'Ana Prado' where id = tests.id('lawyer_a');
update core.profiles set display_name = 'Bruno Lima' where id = tests.id('person_a');
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('familia', (select id from core.firm_areas where org_id = tests.id('firm_a')));
select tests.keep('familia_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
update ref.settings set value = '{"host": null}'::jsonb where key = 'site_domain';

-- ---------- Before anything, and who may ask ----------

select tests.sign_in(tests.id('person_a'));
select is(api.site_board() -> 'site', 'null'::jsonb, 'a firm with no site has none on its board');
select is((api.site_board() -> 'may' ->> 'publish')::boolean, true, 'who manages the firm publishes');
select throws_ok($$ select api.site_publish() $$, '22023', 'site_not_built', 'nothing is published before it is built');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select is((api.site_board() -> 'may' ->> 'publish')::boolean, false, 'a lawyer does not publish');
select throws_ok($$ select api.site_start(null) $$, '42501', 'not_allowed', 'nor asks the site built');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok($$ select api.site_start(null) $$, '42501', 'not_in_visit', 'a support visit only reads');
select tests.sign_out();

-- ---------- The build asked ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.site_start('Atendemos aos sábados.', 'not a url') $$, '22023', 'url_invalid',
  'the address of the site the firm has must be one');
select is(api.site_start('Atendemos aos sábados.', 'escritorio-a.test', 'email'), 'escritorio-de-teste-a',
  'who publishes asks it built: its label from the firm''s name');
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select is(api.site_start(null), 'escritorio-de-teste-b', 'the other firm gets its own label');
select tests.sign_out();
select results_eq(
  $$ select stage, current_url, current_from, note, week_at > now() from site.sites where org_id = tests.id('firm_a') $$,
  $$ values ('writing', 'https://escritorio-a.test', 'email', 'Atendemos aos sábados.', true) $$,
  'the site is being written, with what the person confirmed and said, its week a week away');
select ok(exists (select 1 from ops.jobs where kind = 'site.map_sync' and key = tests.id('firm_a')::text)
          and exists (select 1 from ops.jobs where kind = 'site.weekly' and key = tests.id('firm_a')::text)
          and exists (select 1 from ops.jobs where kind = 'site.diagnose' and key = tests.id('firm_a')::text),
  'the map, the week and the reading of the site it has follow');
select is((select count(*)::int from msg.notifications where org_id = tests.id('firm_a')
           and message_key = 'marketing.bell_site_member'), 2, 'each partner and lawyer is asked once on their bell');
select is((select count(*)::int from msg.notifications where user_id = tests.id('attendant_a')), 0,
  'never an attendant');
select is((select count(*)::int from private.attention_site_member() where org_id = tests.id('firm_a')), 2,
  'and each has a line until they answer');
select tests.sign_in(tests.id('person_a'));
select api.site_start('Atendemos aos sábados.');
select tests.sign_out();
select is((select count(*)::int from msg.notifications where org_id = tests.id('firm_a')
           and message_key = 'marketing.bell_site_member'), 2, 'asked again, nobody is asked twice');

-- ---------- The map and the pages ----------

select tests.as_worker();
select is(worker.site_map_target(tests.id('firm_a')) -> 'facts' -> 'firm' ->> 'name', 'Escritório de Teste A',
  'the map reads the firm''s facts');
select is(worker.site_map_target(tests.id('firm_a')) -> 'facts' -> 'areas' -> 0 ->> 'name', 'Família',
  'with its areas in use');
select is(worker.site_map_saved(tests.id('firm_a'), jsonb_build_array(
  jsonb_build_object('key', 'inicio', 'role', 'inicio', 'ref', null, 'path', '/',
    'title', 'Escritório de Teste A', 'description', 'Advocacia em Família.'),
  jsonb_build_object('key', 'area-' || tests.id('familia'), 'role', 'area', 'ref', tests.id('familia'),
    'path', '/areas/familia', 'title', 'Família · Escritório de Teste A', 'description', 'Divórcio e guarda.'),
  jsonb_build_object('key', 'contato', 'role', 'contato', 'ref', null, 'path', '/contato',
    'title', 'Contato · Escritório de Teste A', 'description', 'Fale com o escritório.'),
  jsonb_build_object('key', 'privacidade', 'role', 'privacidade', 'ref', null, 'path', '/privacidade',
    'title', 'Privacidade · Escritório de Teste A', 'description', 'Como o site trata os dados.')),
  md5('facts')), 'changed', 'the map is kept');
select tests.sign_out();
select tests.keep('home_a', (select id from site.site_pages where org_id = tests.id('firm_a') and key = 'inicio'));
select tests.keep('area_a', (select id from site.site_pages where org_id = tests.id('firm_a') and role = 'area'));
select tests.keep('contact_a', (select id from site.site_pages where org_id = tests.id('firm_a') and key = 'contato'));
select results_eq(
  $$ select key, content_state from site.site_pages where org_id = tests.id('firm_a') order by key $$,
  format($$ values ('area-%s', 'waiting'), ('contato', 'waiting'), ('inicio', 'waiting'), ('privacidade', 'written') $$,
         tests.id('familia')),
  'each page OneJur writes is owed its words; the privacy page is the code''s own');
select is((select count(*)::int from ops.jobs where kind = 'site.page_write'
           and key in (tests.id('home_a')::text, tests.id('area_a')::text, tests.id('contact_a')::text)), 3,
  'each owed page has its job');
-- The worker's writings are called as the test's own role here: their arguments read the tables.
select isnt(worker.site_page_target(tests.id('home_a')), null, 'a page owed is read to be written');
select is(worker.site_page_target((select id from site.site_pages where key = 'privacidade'
                                   and org_id = tests.id('firm_a'))), null, 'never the privacy page');
select is(worker.site_page_written(tests.id('home_a'), now() - interval '1 day', null, '{}'::jsonb), 'stale',
  'a writing of another ask is stale');
select throws_ok(format($$ select worker.site_page_written(%L, (select asked_at from site.site_pages where id = %L),
  null, '{"content": {"heading": "Olá — bem-vindo", "lead": "x", "blocks": [{"key": "a", "kind": "text",
  "heading": null, "paragraphs": ["x"]}], "summary": null}, "findings": []}'::jsonb) $$,
  tests.id('home_a'), tests.id('home_a')), '22023', 'output_invalid', 'never a dash');
select is(worker.site_page_written(tests.id('area_a'), (select asked_at from site.site_pages where id = tests.id('area_a')),
  null, null), 'failed', 'a page the AI never wrote fails');
select is(worker.site_page_target(tests.id('area_a')) ->> 'key', 'area-' || tests.id('familia'),
  'and is owed again');
select is(worker.site_page_written(tests.id('home_a'), (select asked_at from site.site_pages where id = tests.id('home_a')),
  null, '{"content": {"heading": "Advocacia de família", "lead": "Atendemos famílias.", "blocks": [{"key": "quem",
  "kind": "text", "heading": null, "paragraphs": ["Somos um escritório."]}], "summary": "Família."},
  "findings": [], "title": "Advocacia de família em Goiânia", "description": "Divórcio, guarda e pensão."}'::jsonb),
  'written', 'a page written is kept');
select results_eq(
  $$ select content_state, title, head_by from site.site_pages where id = tests.id('home_a') $$,
  $$ values ('written', 'Advocacia de família em Goiânia', 'onejur') $$, 'with the title OneJur wrote');
select is(worker.site_page_written(tests.id('area_a'), (select asked_at from site.site_pages where id = tests.id('area_a')),
  null, '{"content": {"heading": "Família", "lead": "Divórcio e guarda.", "blocks": [{"key": "como", "kind": "text",
  "heading": null, "paragraphs": ["Cuidamos do divórcio."]}], "summary": "Família."},
  "findings": [{"rule": "promessa", "text": "garantimos"}], "title": "Advocacia de família em Goiânia",
  "description": "Outra."}'::jsonb), 'written', 'a page the OAB''s rule still finds something in is kept');
select is((select title from site.site_pages where id = tests.id('area_a')), 'Família · Escritório de Teste A',
  'never with a title another page has');
select is((select stage from site.sites where org_id = tests.id('firm_a')), 'writing', 'a page still owed keeps it writing');
select worker.site_page_written(tests.id('contact_a'), (select asked_at from site.site_pages where id = tests.id('contact_a')),
  null, '{"content": {"heading": "Contato", "lead": "Fale conosco.", "blocks": [{"key": "onde", "kind": "text",
  "heading": null, "paragraphs": ["Estamos em Goiânia."]}], "summary": null}, "findings": []}'::jsonb);
select is((select stage from site.sites where org_id = tests.id('firm_a')), 'assembled', 'every page written: assembled');
select is((select count(*)::int from private.attention_site_publish() where org_id = tests.id('firm_a')), 0,
  'no line to publish while the platform has no domain');

-- ---------- A person's hand on the pages ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok(format($$ select api.site_page_head_save(%L, 'Advocacia de família em Goiânia', 'Nova.') $$,
  tests.id('contact_a')), '23505', 'title_repeated', 'a title another page has is refused');
select lives_ok(format($$ select api.site_page_head_save(%L, 'Fale com o escritório', 'Telefone e endereço.') $$,
  tests.id('contact_a')), 'a person writes a page''s head');
select throws_ok(format($$ select api.site_page_hidden(%L, true) $$, tests.id('home_a')), '22023', 'not_area',
  'only an area''s page is taken out');
select throws_ok(format($$ select api.site_page_rewrite(%L, 'nada', 'Mais curto, por favor.') $$, tests.id('home_a')),
  '22023', 'block_unknown', 'a rewrite names a block the page has');
select lives_ok(format($$ select api.site_page_rewrite(%L, 'quem', 'Mais curto, por favor.') $$, tests.id('home_a')),
  'or the block it has');
select tests.sign_out();
select ok(exists (select 1 from ops.jobs where kind = 'site.page_write' and key = tests.id('home_a')::text),
  'and OneJur writes it again');
select is((select head_by from site.site_pages where id = tests.id('contact_a')), 'person', 'the head kept as theirs');
select tests.sign_in(tests.id('person_b'));
select throws_ok(format($$ select api.site_page_rewrite(%L, null, 'Mais curto, por favor.') $$, tests.id('home_a')),
  'P0002', 'page_not_found', 'never another firm''s page');
select is(jsonb_array_length(api.site_board() -> 'pages'), 0, 'nor on its board');
select tests.sign_out();

-- ---------- The publication ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.site_publish() $$, '22023', 'no_platform_domain',
  'nothing is published without the platform''s domain');
select tests.sign_out();
update ref.settings set value = '{"host": "sites.test"}'::jsonb where key = 'site_domain';
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.site_publish() $$, '22023', 'findings', 'nor while the OAB''s rule finds something');
select api.site_page_hidden(tests.id('area_a'), true);
select tests.sign_out();
select is((select count(*)::int from private.attention_site_publish() where org_id = tests.id('firm_a')), 1,
  'with the domain, who publishes has a line');
select tests.sign_in(tests.id('person_a'));
select is(api.site_publish(), 1, 'the area''s page taken out, the site is published');
select is(api.site_publish(), 1, 'asked again on its way, it is the same version');
select tests.sign_out();
select results_eq(
  $$ select stage, publish_asked_version, published_version from site.sites where org_id = tests.id('firm_a') $$,
  $$ values ('published', 1, 0) $$, 'the version is asked');
select is((select count(*)::int from private.attention_site_publish() where org_id = tests.id('firm_a')), 0,
  'and the line closes');
select tests.as_worker();
select results_eq(
  $$ select (t ->> 'version')::int, t ->> 'origin', jsonb_array_length(t -> 'pages')
     from worker.site_build_target(tests.id('firm_a')) t $$,
  $$ values (1, 'https://escritorio-de-teste-a.sites.test', 3) $$,
  'the build reads the version, its address and the pages shown');
select tests.keep('zip1', (select file_id from worker.site_build_file_reserve(tests.id('firm_a'), 1, 2048)));
select is(worker.file_measured(tests.id('zip1'), repeat('a', 64), 2048, 'application/zip', null), 'stored',
  'its ZIP is the firm''s file');
select is(worker.site_built(tests.id('firm_a'), 1, tests.id('zip1'), 'https://escritorio-de-teste-a.sites.test',
  '[{"path": "index.html", "type": "text/html", "bytes": 100, "sha256": "x"}]'::jsonb, 2048, now()), 'published',
  'the version built is published');
select is(worker.site_built(tests.id('firm_a'), 1, tests.id('zip1'), 'https://escritorio-de-teste-a.sites.test',
  '[{"path": "index.html"}]'::jsonb, 2048, now()), 'stale', 'never twice');
select is(worker.site_sync_list() -> 0 -> 'hosts', '["escritorio-de-teste-a.sites.test"]'::jsonb,
  'the server serves it by its label');
select is(worker.site_synced(jsonb_build_array(jsonb_build_object('org_id', tests.id('firm_a'), 'version', 1))), 1,
  'and says when it is on disk');
select tests.sign_out();
select is(api.site_host_allowed('escritorio-de-teste-a.sites.test'), true, 'the edge may answer for a published site');
select is(api.site_host_allowed('escritorio-de-teste-b.sites.test'), false, 'never for one not published');

-- ---------- Each lawyer's yes ----------

select tests.sign_in(tests.id('attendant_a'));
select throws_ok($$ select api.site_member_save(true, 'Atendente', false, '{}', repeat('x', 50)) $$, '42501',
  'not_lawyer', 'an attendant does not appear');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.site_member_save(true, 'Advogada', false, '{}', 'curto') $$, '22023', 'text_invalid',
  'a yes keeps the text read');
select lives_ok(format($$ select api.site_member_save(true, 'Advogada', true, array[%L, %L]::uuid[],
  'Concordo em aparecer no site do escritório com meu nome e minha OAB.') $$, tests.id('familia'), tests.id('familia_b')),
  'a lawyer says yes, with what');
select is((api.site_board() -> 'may' ->> 'sign')::boolean, true, 'and may sign an article');
select is((api.site_board() -> 'facts' ->> 'team')::int, 1, 'the board counts who appears on the site');
select is(api.site_board() -> 'facts' -> 'areas', '[]'::jsonb, 'and leaves out an area whose page was taken out');
select is((api.site_board() -> 'facts' ->> 'logo')::boolean, false, 'and says the firm has no logo yet');
select tests.sign_out();
select is((select area_ids from site.site_members where user_id = tests.id('lawyer_a')), array[tests.id('familia')],
  'only the firm''s own areas');
select is((select count(*)::int from private.attention_site_member() where for_user = tests.id('lawyer_a')), 0,
  'their line closes');
select is((select changed_at is not null from site.sites where org_id = tests.id('firm_a')), true,
  'and the published site waits to be published again');
select is((select (detail ->> 'changed')::boolean from private.attention_site_publish()
           where org_id = tests.id('firm_a')), true, 'said as a change');
select is(private.site_facts(tests.id('firm_a')) -> 'team' -> 0 ->> 'name', 'Ana Prado', 'the site shows them');
select is(private.site_facts(tests.id('firm_a')) -> 'team' -> 0 -> 'registrations', '["OAB/GO 38301"]'::jsonb,
  'with their registration');
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.site_member_save(false, null, null, null, null) $$, 'a partner says no');
select tests.sign_out();
select is((select count(*)::int from private.attention_site_member() where org_id = tests.id('firm_a')), 0,
  'an answer, yes or no, closes the line');
select is(jsonb_array_length(private.site_facts(tests.id('firm_a')) -> 'team'), 1, 'who said no is not shown');

-- ---------- The subjects and the articles ----------

insert into mkt.asked_topics (org_id, area_id, period_from, period_to, state, read_at, subjects)
values (tests.id('firm_a'), tests.id('familia'), current_date - 30, current_date - 1, 'done', now(),
        '[{"titulo": "Como pedir a guarda", "chave": "guarda", "perguntas": 7, "exemplos": ["Quero a guarda."]},
          {"titulo": "Pensão atrasada", "chave": "pensao", "perguntas": 3, "exemplos": []}]'::jsonb);
select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.site_board() -> 'topics'), 2, 'the subjects asked are offered');
select is(api.site_board() -> 'topics' -> 0 ->> 'key', 'guarda', 'the most asked first');
select lives_ok(format($$ select api.site_topic_dismiss(%L, 'pensao') $$, tests.id('familia')), 'one set aside');
select is(jsonb_array_length(api.site_board() -> 'topics'), 1, 'is offered no more');
select throws_ok(format($$ select api.site_article_ask(%L, 'guarda', %L) $$, tests.id('familia'), tests.id('person_a')),
  '22023', 'author_invalid', 'only a lawyer who appears signs');
select tests.keep('article_a', api.site_article_ask(tests.id('familia'), 'guarda', tests.id('lawyer_a')));
select is(jsonb_array_length(api.site_board() -> 'topics'), 0, 'a subject with an article is offered no more');
select tests.sign_out();
select is(worker.site_article_target(tests.id('article_a')) -> 'examples', '["Quero a guarda."]'::jsonb,
  'OneJur reads the questions as people wrote them');
select is(worker.site_article_written(tests.id('article_a'),
  (select asked_at from site.site_articles where id = tests.id('article_a')),
  '{"title": "Como pedir a guarda dos filhos", "description": "O que a lei diz.",
    "answer": "A guarda é pedida ao juiz da vara de família.", "sections": [], "sources": [], "findings": []}'::jsonb),
  'waiting', 'the article written waits for its lawyer');
select is((select slug from site.site_articles where id = tests.id('article_a')), 'como-pedir-a-guarda-dos-filhos',
  'its address from its title');
select is((select count(*)::int from private.attention_site_article() where for_user = tests.id('lawyer_a')), 1,
  'the lawyer who signs has a line');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format($$ select api.site_article_decide(%L, true, 'x') $$, tests.id('article_a')), '42501',
  'not_author', 'only the lawyer who signs approves');
select tests.sign_out();
select tests.sign_in(tests.id('lawyer_a'));
select throws_ok(format($$ select api.site_article_decide(%L, true, 'x') $$, tests.id('article_a')), '40001',
  'article_changed', 'the very text they read');
select lives_ok(format($$ select api.site_article_decide(%L, true, %L) $$, tests.id('article_a'),
  api.site_board() -> 'articles' -> 0 ->> 'hash'), 'the lawyer approves the text on their board');
select tests.sign_out();
select is(private.site_facts(tests.id('firm_a')) -> 'articles' -> 0 -> 'author' ->> 'registration', 'OAB/GO 38301',
  'the site shows it signed');

-- ---------- The firm's own domain ----------

select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.site_domain_set('escritorio.test') $$, '22023', 'host_invalid', 'the www with the domain');
select throws_ok($$ select api.site_domain_set('www.sites.test') $$, '22023', 'host_platform', 'never the platform''s');
select tests.keep('domain_a', api.site_domain_set('https://WWW.Escritorio-A.test/'));
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select throws_ok($$ select api.site_domain_set('www.escritorio-a.test') $$, '23505', 'host_taken',
  'never one another firm gave');
select tests.sign_out();
select is((select count(*)::int from private.attention_site_domain_entry() where org_id = tests.id('firm_a')), 1,
  'who gave it has a line while its entry is awaited');
select tests.as_worker();
select is(worker.site_domain_target(tests.id('domain_a')) ->> 'target', 'escritorio-de-teste-a.sites.test',
  'it should point to the site''s label');
select is(worker.site_domain_checked(tests.id('domain_a'), '{"provider": "Registro.br", "mx": ["mx.escritorio-a.test"],
  "seen": "outro.test", "problem": "elsewhere", "pointing": false, "live": false}'::jsonb), 'waiting',
  'a name that points elsewhere waits');
select is(worker.site_domain_checked(tests.id('domain_a'), '{"provider": "Registro.br", "mx": ["mx2.escritorio-a.test"],
  "seen": "escritorio-de-teste-a.sites.test", "pointing": true, "live": true}'::jsonb), 'live', 'then it is live');
select tests.sign_out();
select is((select array_agg(message_key order by message_key) from msg.notifications
           where source_key like 'site.domain%'),
  array['marketing.bell_site_domain_elsewhere', 'marketing.bell_site_domain_live', 'marketing.bell_site_domain_mail'],
  'who gave it is told: elsewhere, its e-mail entries changed, live');
select is((select publish_asked_version from site.sites where org_id = tests.id('firm_a')), 2,
  'the published site is built again with its own address');
select is(api.site_host_allowed('www.escritorio-a.test'), true, 'the edge may answer for it');
select is((select count(*)::int from private.attention_site_domain_mail() where org_id = tests.id('firm_a')), 1,
  'the e-mail entries changed wait for who gave it');

-- ---------- A reading, the take-down, the nets ----------

select tests.sign_in(tests.id('person_a'));
select tests.keep('reading_a', api.site_diagnosis_ask(null));
select is(api.site_diagnosis_ask('www.outro-site.test'), tests.id('reading_a'), 'one reading at a time');
select tests.sign_out();
select tests.as_worker();
select is(worker.site_diagnosed(tests.id('reading_a'), '{"blocking": []}'::jsonb, null), 'done', 'a reading is kept');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select lives_ok($$ select api.site_take_down() $$, 'who publishes takes it down');
select throws_ok($$ select api.site_take_down() $$, '22023', 'not_published', 'once');
select tests.sign_out();
select is(api.site_host_allowed('escritorio-de-teste-a.sites.test'), false, 'the edge answers for it no more');
select tests.as_worker();
select lives_ok($$ select worker.reconcile_site_map(), worker.reconcile_site_page_write(),
  worker.reconcile_site_article_write(), worker.reconcile_site_build(), worker.reconcile_site_sync(),
  worker.reconcile_site_diagnose(), worker.reconcile_site_domain(), worker.reconcile_site_weekly() $$,
  'the nets run');
select is(worker.site_weekly(tests.id('firm_b')), 'early', 'a week not due waits');
select tests.sign_out();
select is((select count(*)::int from site.site_pages where org_id = tests.id('firm_b')), 0,
  'nothing crossed to the other firm');
select lives_ok($$ select set_config('app.erasure', 'on', true);
  delete from ops.audit_events where org_id = tests.id('firm_a');
  delete from core.firms where id = tests.id('firm_a') $$,
  'a firm with a site built is erased whole, its versions with their files');

select * from finish();
