-- The Segments (docs/PLANO.md F12; parity MK-029 to MK-031), with two firms: who may make them and who accepts the
-- marketing term for the firm, by the version in force; the people a segment may take, never a minor (by the birth
-- date or a guardian), who said no to the firm's marketing, whose data was erased, nor a test case; each filter; the
-- filters that do not fit; a segment saved, changed, archived with its reason and brought back; the export, with the
-- columns chosen, on the record, within the day's limit and the most a file holds; the page; nothing crosses firms.
select plan(68);

select tests.two_firms();
select tests.keep('lawyer_a', tests.person('advogada.a'));
select tests.member(tests.id('firm_a'), tests.id('lawyer_a'));
select tests.keep('ctrl_a', tests.person('controladoria.a'));
select tests.member(tests.id('firm_a'), tests.id('ctrl_a'), 'controladoria');
insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'),
  (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('familia', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Família'));
select tests.keep('trabalho', (select id from core.firm_areas where org_id = tests.id('firm_a') and name = 'Trabalhista'));
select tests.keep('familia_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
insert into core.area_scripts (org_id, area_id, version, status, script, published_at)
values (tests.id('firm_a'), tests.id('familia'), 1, 'published',
        '{"tipos": [{"chave": "divorcio", "nome": "Divórcio consensual", "documentos": [], "pecas": []},
                    {"chave": "guarda", "nome": "Guarda", "documentos": [], "pecas": []}], "perguntas": []}'::jsonb,
        now());

-- The people of firm A (invented): three adults a segment may take, two minors, one who said no, one erased, one only
-- in a test case and one with no case.
insert into core.people (org_id, full_name, birth_date, city, uf, profession) values
  (tests.id('firm_a'), 'Ana Exemplo Teste', '1980-03-10', 'São Paulo', 'SP', 'Professora'),
  (tests.id('firm_a'), 'Bruno Exemplo Teste', (current_date - interval '36 years 2 months')::date, 'sao  paulo', 'SP',
   'Engenheiro'),
  (tests.id('firm_a'), 'Carla Exemplo Teste', (current_date - interval '10 years')::date, 'Campinas', 'SP', null),
  (tests.id('firm_a'), 'Davi Exemplo Teste', null, 'Campinas', 'SP', null),
  (tests.id('firm_a'), 'Elisa Exemplo Teste', '1975-01-20', 'Goiânia', 'GO', 'Advogada'),
  (tests.id('firm_a'), 'Fábio Exemplo Teste', '1985-05-05', 'Goiânia', 'GO', null),
  (tests.id('firm_a'), 'Gil Exemplo Teste', '1970-07-07', 'Goiânia', 'GO', null),
  (tests.id('firm_a'), 'Hugo Exemplo Teste', '1988-08-08', 'Goiânia', 'GO', null),
  (tests.id('firm_a'), 'Iara Exemplo Teste', '1990-09-09', 'Goiânia', 'GO', null),
  (tests.id('firm_b'), 'Joana Exemplo Teste', '1980-01-01', 'Goiânia', 'GO', null);
select tests.keep(split_part(full_name, ' ', 1), id) from core.people;
update core.people set marketing_off_at = now(), marketing_off_how = 'phone' where id = tests.id('Fábio');
update core.people set erased_at = now() where id = tests.id('Gil');

insert into cases.cases (org_id, number, area_id, case_type, origin, stage, opened_by, is_test) values
  (tests.id('firm_a'), 1, tests.id('familia'), 'divorcio', 'conversation', 'filed', tests.id('person_a'), false),
  (tests.id('firm_a'), 2, tests.id('trabalho'), null, 'ads', 'closed', tests.id('person_a'), false),
  (tests.id('firm_a'), 3, tests.id('familia'), 'guarda', 'hand', 'documents', tests.id('person_a'), false),
  (tests.id('firm_a'), 4, tests.id('familia'), 'divorcio', 'hand', 'documents', tests.id('person_a'), true),
  (tests.id('firm_b'), 1, tests.id('familia_b'), null, 'hand', 'documents', tests.id('person_b'), false);
select tests.keep('c' || number || case when org_id = tests.id('firm_b') then 'b' else '' end, id) from cases.cases;
insert into cases.parties (case_id, org_id, person_id, role) values
  (tests.id('c1'), tests.id('firm_a'), tests.id('Ana'), 'author'),
  (tests.id('c1'), tests.id('firm_a'), tests.id('Carla'), 'author'),
  (tests.id('c2'), tests.id('firm_a'), tests.id('Bruno'), 'author'),
  (tests.id('c2'), tests.id('firm_a'), tests.id('Fábio'), 'author'),
  (tests.id('c2'), tests.id('firm_a'), tests.id('Gil'), 'author'),
  (tests.id('c3'), tests.id('firm_a'), tests.id('Davi'), 'author'),
  (tests.id('c4'), tests.id('firm_a'), tests.id('Hugo'), 'author'),
  (tests.id('c1b'), tests.id('firm_b'), tests.id('Joana'), 'author');
insert into cases.parties (case_id, org_id, person_id, role, guardian_of)
select tests.id('c3'), tests.id('firm_a'), tests.id('Elisa'), 'guardian', x.id
from cases.parties x where x.person_id = tests.id('Davi');
-- Ana came to the Funil by the firm's site; her lawsuit was judged for her.
select private.funnel_stages_ensure(tests.id('familia'));
insert into mkt.funnel_cards (org_id, area_id, person_id, opened_at, stage_id, furthest_stage_id, rule_version, origin)
select tests.id('firm_a'), tests.id('familia'), tests.id('Ana'), now(), s.id, s.id, 'funil-v1', 'site'
from mkt.funnel_stages s where s.area_id = tests.id('familia') and s.key = 'novo_contato';
insert into lawsuits.lawsuits (org_id, case_id, court, origin, status)
values (tests.id('firm_a'), tests.id('c1'), 'TJGO', 'plan', 'planned') returning tests.keep('lawsuit_1', id);
insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, result, rule)
values (tests.id('firm_a'), tests.id('lawsuit_1'), tests.id('c1'), 'sentenca', 'procedente', 'sentenca-v1');

-- ---------- The page and the term ----------

select tests.sign_in(tests.id('lawyer_a'));
select is(api.segments() -> 'numbers', '{"reachable": 3, "refused": 1, "minors": 2}'::jsonb,
  'the page counts who a segment may take, who said no and the minors, for any person of the firm');
select is(api.segments() -> 'may', '{"manage": false, "accept": false}'::jsonb, 'a lawyer only reads');
select is(api.segments() -> 'segments', 'null'::jsonb, 'and sees no segment');
select tests.sign_out();
select tests.sign_in(tests.id('ctrl_a'));
select is(api.segments() -> 'may', '{"manage": true, "accept": false}'::jsonb,
  'the controladoria makes segments and does not accept the term');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.segments() -> 'may', '{"manage": true, "accept": true}'::jsonb, 'a sócio does both');
select is((api.segments() #>> '{term,published}')::boolean, false, 'with no term published yet');
select is(api.segment_count('{}'::jsonb), '{"ok": false, "code": "term_missing"}'::jsonb,
  'no segment is counted before the term');
select throws_ok($$ select api.segment_save(null, 'Todos', '{}'::jsonb) $$, '42501', 'term_missing',
  'nor made');
select throws_ok($$ select api.marketing_term_accept(null) $$, '22023', 'term_changed',
  'a term that was not published is not accepted');
select tests.sign_out();

insert into core.consent_terms (key, version, title, body)
values ('marketing-escritorio', 1, 'Termo de marketing', repeat('O escritório assume o uso dos dados. ', 3))
returning tests.keep('term_1', id);

select tests.sign_in(tests.id('ctrl_a'));
select throws_ok(format('select api.marketing_term_accept(%L)', tests.id('term_1')), '42501', 'not_allowed',
  'the controladoria does not accept the term for the firm');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select set_config('app.visit', 'on', true);
select throws_ok(format('select api.marketing_term_accept(%L)', tests.id('term_1')), '42501', 'not_in_visit',
  'nor does a support visit');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'), 'aal1');
select throws_ok(format('select api.marketing_term_accept(%L)', tests.id('term_1')), '42501', 'no_firm',
  'nor a session with no second factor');
select tests.sign_out();
select tests.sign_in(tests.id('person_a'));
select is(api.marketing_term_accept(tests.id('term_1')), 'accepted', 'a sócio accepts the version they read');
select is(api.marketing_term_accept(tests.id('term_1')), 'unchanged', 'once');
select tests.sign_out();
select results_eq(
  $$ select accepted_by, (select metadata ->> 'version' from ops.audit_events
                          where action = 'core.firm_term_accepted' and org_id = tests.id('firm_a'))
     from core.firm_term_acceptances where org_id = tests.id('firm_a') $$,
  $$ values (tests.id('person_a'), '1'::text) $$, 'for the firm, on the record with the version');

-- ---------- Who a segment takes, filter by filter ----------

select tests.sign_in(tests.id('ctrl_a'));
select is(api.segment_count('{}'::jsonb), '{"ok": true, "count": 3}'::jsonb,
  'every adult with a real case who did not say no: never a minor, who said no, who was erased nor a test case');
select is(api.segment_count(format('{"area": "%s"}', tests.id('familia'))::jsonb) ->> 'count', '2',
  'an area takes the people of its cases: the guardian of a minor, not the minor');
select is(api.segment_count(format('{"area": "%s", "case_types": ["divorcio"]}', tests.id('familia'))::jsonb) ->> 'count',
  '1', 'a kind of case of the area''s script');
select is(api.segment_count('{"origins": ["site"]}'::jsonb) ->> 'count', '1', 'the channel of the Funil''s card');
select is(api.segment_count('{"origins": ["ads"]}'::jsonb) ->> 'count', '1', 'a case opened by an ad');
select is(api.segment_count('{"origins": ["other"]}'::jsonb) ->> 'count', '1', 'with no channel known, other');
select is(api.segment_count('{"outcomes": ["procedente"]}'::jsonb) ->> 'count', '1', 'what a lawsuit came to');
select is(api.segment_count('{"active": true}'::jsonb) ->> 'count', '2', 'with a case going');
select is(api.segment_count('{"active": false}'::jsonb) ->> 'count', '1', 'or with none');
select is(api.segment_count('{"cities": ["Sao Paulo"]}'::jsonb) ->> 'count', '2',
  'a city as words, with no accents, case nor extra spaces');
select is(api.segment_count('{"ufs": ["GO"]}'::jsonb) ->> 'count', '1', 'a state');
select is(api.segment_count('{"professions": ["professora"]}'::jsonb) ->> 'count', '1', 'a profession');
select is(api.segment_count('{"age_min": 40}'::jsonb) ->> 'count', '2', 'the least age');
select is(api.segment_count('{"age_max": 40}'::jsonb) ->> 'count', '1', 'the most');
select is(api.segment_count('{"origins": ["site"], "ufs": ["GO"]}'::jsonb) ->> 'count', '0', 'every filter at once');

select is(api.segment_count('{"bairro": ["Centro"]}'::jsonb), '{"ok": false, "code": "filters_invalid"}'::jsonb,
  'a filter it does not know');
select is(api.segment_count('{"case_types": ["divorcio"]}'::jsonb) ->> 'code', 'filters_invalid',
  'a kind of case with no area of the firm''s own');
select is(api.segment_count('{"origins": ["agency"]}'::jsonb) ->> 'code', 'filters_invalid',
  'the agency outside a module''s area');
select is(api.segment_count('{"age_min": 12}'::jsonb) ->> 'code', 'filters_invalid', 'an age under 18');
select is(api.segment_count('{"age_min": 50, "age_max": 30}'::jsonb) ->> 'code', 'filters_invalid',
  'the least above the most');
select is(api.segment_count(format('{"area": "%s"}', tests.id('familia_b'))::jsonb) ->> 'code', 'filters_invalid',
  'an area of another firm');
select tests.sign_out();

-- ---------- A segment saved, changed, archived and brought back ----------

select tests.sign_in(tests.id('lawyer_a'));
select throws_ok($$ select api.segment_save(null, 'Todos', '{}'::jsonb) $$, '42501', 'not_allowed',
  'a lawyer makes no segment');
select tests.sign_out();
select tests.sign_in(tests.id('ctrl_a'));
select tests.keep('seg_sp', api.segment_save(null, '  Clientes   de São Paulo ', '{"cities": ["São Paulo"], "ufs": [], "active": null}'::jsonb));
select tests.sign_out();
select results_eq(
  $$ select name, filters, created_by from mkt.segments where id = tests.id('seg_sp') $$,
  $$ values ('Clientes de São Paulo'::text, '{"cities": ["São Paulo"]}'::jsonb, tests.id('ctrl_a')) $$,
  'the controladoria makes one: the name with its spaces folded, no empty filter kept');
select is((select count(*)::int from ops.audit_events where action = 'mkt.segment_created' and org_id = tests.id('firm_a')),
  1, 'on the record');
select tests.sign_in(tests.id('person_a'));
select throws_ok($$ select api.segment_save(null, 'clientes de são paulo', '{}'::jsonb) $$, '23505', 'name_taken',
  'two in use never share a name');
select throws_ok($$ select api.segment_save(null, 'Oi', '{}'::jsonb) $$, '22023', 'name_invalid', 'a name of 3 at least');
select throws_ok($$ select api.segment_save(null, 'Crianças', '{"age_max": 10}'::jsonb) $$, '22023', 'filters_invalid',
  'filters that do not fit');
select is(api.segment_save(tests.id('seg_sp'), 'Clientes de São Paulo', '{"cities": ["São Paulo"], "age_min": 40}'::jsonb),
  tests.id('seg_sp'), 'a sócio changes it');
select tests.keep('seg_all', api.segment_save(null, 'Todos os clientes', '{}'::jsonb));
select is(jsonb_array_length(api.segments() -> 'segments'), 2, 'the page lists the segments');
select is((select jsonb_agg(s ->> 'count' order by s ->> 'name') from jsonb_array_elements(api.segments() -> 'segments') s),
  '["1", "3"]'::jsonb, 'each with how many it holds now');
select throws_ok(format('select api.segment_archive(%L, %L)', tests.id('seg_sp'), 'x'), '22023', 'reason_invalid',
  'archived only with a reason');
select is(api.segment_archive(tests.id('seg_sp'), 'Campanha encerrada'), 'archived', 'archived with its reason');
select tests.sign_out();
select is((select archived_reason from mkt.segments where id = tests.id('seg_sp')), 'Campanha encerrada',
  'which stays with it');
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.segment_save(%L, %L, %L)', tests.id('seg_sp'), 'Outro nome', '{}'),
  'P0002', 'segment_not_found', 'an archived one is not changed');
select tests.keep('seg_sp2', api.segment_save(null, 'Clientes de São Paulo', '{"ufs": ["SP"]}'::jsonb));
select throws_ok(format('select api.segment_archive(%L, null)', tests.id('seg_sp')), '23505', 'name_taken',
  'nor brought back over another in use with its name');
select api.segment_archive(tests.id('seg_sp2'), 'Nome repetido');
select is(api.segment_archive(tests.id('seg_sp'), null), 'restored', 'it comes back once the name is free');

-- ---------- The export ----------

select throws_ok(format('select api.segment_export(%L, %L)', tests.id('seg_all'), '{nome,cpf}'), '22023',
  'columns_invalid', 'only the columns a spreadsheet of marketing takes');
select is(api.segment_export(tests.id('seg_all'), '{primeiro_nome,telefone,origem,resultado,nome}') -> 'rows',
  '[{"nome": "Ana Exemplo Teste", "primeiro_nome": "Ana", "telefone": null, "origem": ["site"], "resultado": ["procedente"]},
    {"nome": "Bruno Exemplo Teste", "primeiro_nome": "Bruno", "telefone": null, "origem": ["ads"], "resultado": []},
    {"nome": "Elisa Exemplo Teste", "primeiro_nome": "Elisa", "telefone": null, "origem": ["other"], "resultado": []}]'::jsonb,
  'the people by name, with the columns chosen alone');
select results_eq(
  $$ select metadata from ops.audit_events where action = 'mkt.segment_exported' and org_id = tests.id('firm_a') $$,
  $$ values ('{"people": 3, "columns": ["primeiro_nome", "telefone", "origem", "resultado", "nome"]}'::jsonb) $$,
  'on the record: how many people and which columns, never who');
select throws_ok(format('select api.segment_export(%L, %L)', tests.id('seg_sp2'), '{nome}'), 'P0002',
  'segment_not_found', 'an archived segment is not exported');
select tests.sign_out();
update ref.settings set value = value || '{"export_most": 2}'::jsonb where key = 'segments';
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.segment_export(%L, %L)', tests.id('seg_all'), '{nome}'), '54000', 'too_many',
  'never more people than a file holds');
select tests.sign_out();
update ref.settings set value = value || '{"export_most": 20000, "exports_daily": 1}'::jsonb where key = 'segments';
select tests.sign_in(tests.id('person_a'));
select throws_ok(format('select api.segment_export(%L, %L)', tests.id('seg_all'), '{nome}'), '54000', 'daily_limit',
  'nor more exports a day than the limit, for each person');
select tests.sign_out();
select tests.sign_in(tests.id('ctrl_a'));
select is((api.segment_export(tests.id('seg_all'), '{nome}') ->> 'left')::int, 0, 'whose limit is their own');
select tests.sign_out();
update ref.settings set value = value || '{"exports_daily": 20}'::jsonb where key = 'segments';
select tests.sign_in(tests.id('ctrl_a'));
select set_config('app.visit', 'on', true);
select throws_ok(format('select api.segment_export(%L, %L)', tests.id('seg_all'), '{nome}'), '42501', 'not_in_visit',
  'a support visit exports nothing');
select tests.sign_out();

-- ---------- A new version of the term ----------

update core.consent_terms set retired_at = now() where id = tests.id('term_1');
insert into core.consent_terms (key, version, title, body)
values ('marketing-escritorio', 2, 'Termo de marketing', repeat('O escritório assume o uso dos dados, de novo. ', 3))
returning tests.keep('term_2', id);
select tests.sign_in(tests.id('person_a'));
select is(api.segment_count('{}'::jsonb) ->> 'code', 'term_missing', 'a new version is accepted again');
select ok((api.segments() #>> '{term,acceptedBefore}')::boolean, 'and the page knows the firm accepted one before');
select is(api.segments() #>> '{segments,0,count}', null, 'until then no segment is counted');
select throws_ok(format('select api.marketing_term_accept(%L)', tests.id('term_1')), '22023', 'term_changed',
  'the version that left force is refused');
select is(api.marketing_term_accept(tests.id('term_2')), 'accepted', 'the new one is accepted');
select tests.sign_out();

-- ---------- Nothing crosses firms ----------

select tests.sign_in(tests.id('person_b'));
select is(api.segments() -> 'numbers', '{"reachable": 1, "refused": 0, "minors": 0}'::jsonb,
  'firm B counts its own people');
select is(jsonb_array_length(api.segments() -> 'segments'), 0, 'and sees none of firm A''s segments');
select is(api.segment_count('{}'::jsonb) ->> 'code', 'term_missing', 'a firm''s term is its own');
select throws_ok($$ select count(*) from mkt.segments $$, '42501', null, 'and no table is read directly');
select tests.sign_out();

select * from finish();
