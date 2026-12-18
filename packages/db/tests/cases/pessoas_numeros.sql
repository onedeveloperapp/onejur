-- Who the firm serves (parity MK-021), with two firms: with no area every person, their standing equal to the menu's
-- views, their channels, ages, areas, outcomes, cities, states and professions, each tile its three largest parts with
-- how many there are and their whole; with an area only who has a case there, and its kinds of case in place of the
-- areas; an agency a referral outside a module's area; an area of another firm read as none; never across firms.
select plan(16);

select tests.two_firms();
insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'consumidor', 'Consumidor', 'person'),
       (tests.id('firm_a'), 'familia', 'Família', 'person'),
       (tests.id('firm_b'), 'consumidor', 'Consumidor B', 'person');
select tests.keep('cons', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'consumidor'));
select tests.keep('fam', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'familia'));
select tests.keep('area_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));

-- Firm A. Ana (35, Goiânia/GO, professora): a consumer case from an ad, going, judged procedente. Bruno (25, Goiânia/GO,
-- professor): a consumer case from an agency, ended, settled. Clara (a minor, Anápolis/GO): a family case by referral,
-- going. Davi: only registered, no case, no marketing.
select tests.sign_in(tests.id('person_a'));
select tests.keep('case_ana', (api.open_case(tests.id('cons'),
  '{"full_name": "Ana Numeros Teste", "cpf": "529.982.247-25"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('case_bruno', (api.open_case(tests.id('cons'),
  '{"full_name": "Bruno Numeros Teste", "cpf": "111.444.777-35"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.keep('case_clara', (api.open_case(tests.id('fam'),
  '{"full_name": "Clara Numeros Teste", "cpf": "123.456.789-09"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();
select tests.sign_in(tests.id('person_b'));
select tests.keep('case_b', (api.open_case(tests.id('area_b'),
  '{"full_name": "Maria Numeros Outra"}'::jsonb, null, null) ->> 'case')::uuid);
select tests.sign_out();

update cases.cases set channel = 'ads', case_type = 'voo' where id = tests.id('case_ana');
update cases.cases set channel = 'agency', case_type = 'banco', stage = 'closed',
  close_reason = 'Encerrado para o teste dos números.' where id = tests.id('case_bruno');
update cases.cases set channel = 'referral' where id = tests.id('case_clara');
update cases.cases set channel = 'ads' where id = tests.id('case_b');
update core.people p set birth_date = v.born, city = v.city, uf = v.uf, profession = v.job
from (values ('Ana Numeros Teste', (private.brasilia_today() - interval '35 years 2 days')::date, 'Goiânia', 'GO', 'Professora'),
             ('Bruno Numeros Teste', (private.brasilia_today() - interval '25 years 2 days')::date, 'Goiânia', 'GO', 'Professor'),
             ('Clara Numeros Teste', (private.brasilia_today() - interval '9 years')::date, 'Anápolis', 'GO', null),
             ('Maria Numeros Outra', date '1980-01-01', 'Recife', 'PE', 'Médica')) v (name, born, city, uf, job)
where p.full_name = v.name;
insert into core.people (org_id, full_name, marketing_off_at, marketing_off_how)
values (tests.id('firm_a'), 'Davi Numeros Teste', now(), 'phone');

insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, comarca, origin)
values (tests.id('firm_a'), tests.id('case_ana'), '00000018820998090001', 'TJGO', 'juizado', 'Goiânia', 'filing'),
       (tests.id('firm_a'), tests.id('case_bruno'), '00000027320998090001', 'TJGO', 'juizado', 'Goiânia', 'filing');
insert into lawsuits.facts (org_id, lawsuit_id, case_id, kind, result, rule, status, corrected_reason)
select tests.id('firm_a'), l.id, l.case_id, k.kind, k.result, 'resultado-v1', k.status, k.why
from lawsuits.lawsuits l
join (values (tests.id('case_ana'), 'sentenca', 'procedente', 'kept', null),
             (tests.id('case_bruno'), 'acordo', null, 'kept', null),
             (tests.id('case_bruno'), 'sentenca', 'improcedente', 'corrected', 'Lido errado no teste.'))
  k (kase, kind, result, status, why) on k.kase = l.case_id;

create function pg_temp.dim(p_numbers text, p_dim text) returns jsonb language sql as $$
  select p_numbers::jsonb -> 'dims' -> p_dim
$$;
grant execute on function pg_temp.dim(text, text) to authenticated;

-- ---------- No area ----------

select tests.sign_in(tests.id('person_a'));
select set_config('tests.all', api.people_numbers(null)::text, false);
select is((current_setting('tests.all')::jsonb ->> 'registered')::int, 4, 'every person of the firm is counted');
select is(current_setting('tests.all')::jsonb -> 'standing',
  (select jsonb_build_object('open', em_andamento, 'none', sem_caso, 'marketing_off', sem_marketing)
   from api.people_counts()),
  'the standing is the menu''s three views, number for number');
select is(pg_temp.dim(current_setting('tests.all'), 'channel') -> 'items',
  '[{"key": "referral", "name": null, "count": 2}, {"key": "ads", "name": null, "count": 1}]'::jsonb,
  'the channels: an agency counts as a referral outside a module''s area');
select is(pg_temp.dim(current_setting('tests.all'), 'age') -> 'items',
  '[{"key": "18_29", "name": null, "count": 1}, {"key": "30_39", "name": null, "count": 1}, {"key": "minor", "name": null, "count": 1}]'::jsonb,
  'the ages, three largest parts');
select is((pg_temp.dim(current_setting('tests.all'), 'age') ->> 'distinct')::int, 4,
  'with how many parts there are (the one without a birth date too)');
select is(pg_temp.dim(current_setting('tests.all'), 'area') -> 'items',
  jsonb_build_array(jsonb_build_object('key', tests.id('cons')::text, 'name', 'Consumidor', 'count', 2),
                    jsonb_build_object('key', tests.id('fam')::text, 'name', 'Família', 'count', 1)),
  'the areas, by name');
select is(pg_temp.dim(current_setting('tests.all'), 'outcome') -> 'items',
  '[{"key": "acordo", "name": null, "count": 1}, {"key": "procedente", "name": null, "count": 1}]'::jsonb,
  'what their lawsuits came to, a corrected reading left out');
select is(pg_temp.dim(current_setting('tests.all'), 'city') -> 'items',
  '[{"key": "Goiânia/GO", "name": null, "count": 2}, {"key": "Anápolis/GO", "name": null, "count": 1}]'::jsonb,
  'the cities with their state');
select is(pg_temp.dim(current_setting('tests.all'), 'uf') -> 'items',
  '[{"key": "GO", "name": null, "count": 3}]'::jsonb, 'the states');
select is((pg_temp.dim(current_setting('tests.all'), 'profession') ->> 'whole')::int, 2,
  'the professions, with their whole');
select is(pg_temp.dim(current_setting('tests.all'), 'case_type'), null::jsonb,
  'no kind of case with no area chosen');

-- ---------- One area ----------

select set_config('tests.cons', api.people_numbers(tests.id('cons'))::text, false);
select is(current_setting('tests.cons')::jsonb -> 'area' ->> 'name', 'Consumidor', 'the area chosen is said');
select is(current_setting('tests.cons')::jsonb -> 'standing', '{"open": 1, "none": 1, "marketing_off": 0}'::jsonb,
  'only who has a case there, counted by its cases');
select is(pg_temp.dim(current_setting('tests.cons'), 'case_type') -> 'items',
  '[{"key": "banco", "name": "banco", "count": 1}, {"key": "voo", "name": "voo", "count": 1}]'::jsonb,
  'its kinds of case in place of the areas');
select is(api.people_numbers(tests.id('area_b')) -> 'area', 'null'::jsonb, 'another firm''s area reads as none');
select tests.sign_out();

-- ---------- Firm B ----------

select tests.sign_in(tests.id('person_b'));
select is((api.people_numbers(null) ->> 'registered')::int, 1, 'firm B counts only its own person');
select tests.sign_out();

select * from finish();
