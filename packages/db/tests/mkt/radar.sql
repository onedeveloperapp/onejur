-- The Radar geral (docs/PLANO.md F12; MK-067, MK-068), with two firms: the worker keeps the bar's table only whole (the
-- 27 states, each once) and the IBGE's estimate only when it covers the 27, written over the year before, and each
-- state's numbers are written again; a source not read keeps its numbers and is asked again later; the net enqueues a
-- source due with no job, once; anybody of either firm reads the same public counts, and only counts (a state, its
-- lawyers, its people), never a person; whoever is of no firm reads nothing, and a person never reaches the tables nor
-- the worker's functions.
select plan(26);

select tests.two_firms();
select tests.keep('nobody', tests.person('sem.escritorio'));
select set_config('tests.today', private.brasilia_today()::text, true);

-- The bar's table of the scenario: invented counts, one line per state.
select set_config('tests.bar', (
  select jsonb_agg(jsonb_build_object('uf', u, 'lawyers', 1000 * i, 'interns', 1, 'supplementary', 2,
                                      'foreignConsultants', 0, 'total', 1000 * i + 3) order by i)
  from unnest(private.radar_ufs()) with ordinality as x(u, i))::text, true);
-- The IBGE's estimate of the scenario: one invented municipality per state, two in SP, one with no number.
select set_config('tests.towns', (
  select jsonb_agg(t) from (
    select jsonb_build_object('ibgeCode', (i * 100000 + 1000001)::text::int, 'uf', u,
                              'municipality', 'Cidade Inventada ' || u, 'population', 100000 * i) as t
    from unnest(private.radar_ufs()) with ordinality as x(u, i)
    union all
    select jsonb_build_object('ibgeCode', 3599999, 'uf', 'SP', 'municipality', 'Outra Cidade Inventada',
                              'population', 50000)
    union all
    select jsonb_build_object('ibgeCode', 3599998, 'uf', 'SP', 'municipality', 'Sem Número', 'population', '-')
  ) s)::text, true);

-- ---------- Before the first reading ----------

select tests.sign_in(tests.id('person_a'));
select is(api.radar_states(), '{"counted_on": null, "year": null, "states": []}'::jsonb,
  'before the first reading the Radar has no state, never a state at zero');
select tests.sign_out();

select tests.as_worker();
select is(worker.reconcile_radar_read(), 2, 'both sources are due at once');
select is(worker.reconcile_radar_read(), 0, 'a source with its job waiting is not enqueued again');
select tests.sign_out();
select is((select array_agg(key order by key) from ops.jobs where kind = 'ref.radar_read'), array['ibge', 'oab'],
  'one job per source, keyed by it, of no firm');
delete from ops.jobs where kind = 'ref.radar_read';

-- ---------- The bar's table ----------

select tests.as_worker();
select throws_ok(
  format('select worker.radar_bar_saved(%L::jsonb)',
         (select jsonb_agg(c) from jsonb_array_elements(current_setting('tests.bar')::jsonb) c
          where c->>'uf' <> 'SP')),
  'P0001', 'radar_bar_incomplete', 'a table with a state missing is never taken');
select throws_ok(
  format('select worker.radar_bar_saved(%L::jsonb)',
         (select jsonb_agg(case when c->>'uf' = 'SP' then jsonb_set(c, '{uf}', '"GO"') else c end)
          from jsonb_array_elements(current_setting('tests.bar')::jsonb) c)),
  'P0001', 'radar_bar_incomplete', 'nor one with a state twice');
select is(worker.radar_bar_saved(current_setting('tests.bar')::jsonb), 27, 'the whole table is kept');
select tests.sign_out();

select is((select outcome from ref.radar_sources where source = 'oab'), 'read', 'the bar''s reading is recorded');
select is((select next_at from ref.radar_sources where source = 'oab'),
  ((private.brasilia_today() + 1)::timestamp + interval '30 minutes') at time zone 'America/Sao_Paulo',
  'the next reading of the bar is tomorrow at 00:30 in Brasília, after it counts');

select tests.sign_in(tests.id('person_a'));
select is(jsonb_array_length(api.radar_states()->'states'), 27, 'the 27 states are read');
select is(api.radar_states()->>'counted_on', current_setting('tests.today'), 'as of the day the bar counted');
select is(api.radar_states()->'states'->0, '{"uf": "AC", "lawyers": 1000, "population": null}'::jsonb,
  'a state''s people are none until the IBGE is read');
select is((select count(*)::int from jsonb_array_elements(api.radar_states()->'states') s
           where (select array_agg(k order by k) from jsonb_object_keys(s) k) <> array['lawyers', 'population', 'uf']),
  0, 'the Radar holds only counts: a state, its lawyers, its people');
select throws_ok('select count(*) from ref.radar_states', '42501', null, 'a person never reads the tables themselves');
select throws_ok(format('select worker.radar_bar_saved(%L::jsonb)', current_setting('tests.bar')), '42501', null,
  'nor writes them through the worker''s functions');
select tests.sign_out();

-- ---------- The IBGE's estimate ----------

select tests.as_worker();
select throws_ok(
  $$select worker.radar_population_saved(2099,
      '[{"ibgeCode": 5208707, "uf": "GO", "municipality": "Cidade Inventada", "population": 10}]'::jsonb)$$,
  'P0001', 'radar_population_incomplete', 'an estimate that does not cover the 27 states is never taken');
select is(worker.radar_population_saved(2098, current_setting('tests.towns')::jsonb), 28,
  'the estimate is kept, a municipality with no number left out');
select is(worker.radar_population_saved(2099, current_setting('tests.towns')::jsonb), 28,
  'a new year is written over the one before');
select tests.sign_out();
select is((select count(*)::int from ref.radar_population where year <> 2099), 0, 'only the latest year stays');
select is((select next_at > now() + interval '27 days' from ref.radar_sources where source = 'ibge'), true,
  'the next reading of the IBGE is a month away');

select tests.sign_in(tests.id('person_b'));
select is((select s from jsonb_array_elements(api.radar_states()->'states') s where s->>'uf' = 'SP'),
  jsonb_build_object('uf', 'SP', 'lawyers', 26000, 'population', 2600000 + 50000),
  'firm B reads the same public counts: a state''s people are its municipalities summed');
select is(api.radar_states()->>'year', '2099', 'of the IBGE''s latest year');
select tests.sign_out();

-- ---------- A source not read now ----------

select tests.as_worker();
select worker.radar_source_unread('oab', 'status_503');
select worker.radar_source_unread('ibge', 'Falhou: <html>');
select tests.sign_out();
select is((select array_agg(outcome order by source) from ref.radar_sources), array['unavailable', 'status_503'],
  'what came of it is kept as a code, never a text it was given');
select is((select count(*)::int from ref.radar_states where lawyers is not null and population is not null), 27,
  'a source not read keeps its numbers');
update ref.radar_sources set next_at = now() - interval '1 minute' where source = 'ibge';
select tests.as_worker();
select is(worker.reconcile_radar_read(), 1, 'the net asks again only the source whose time came');
select tests.sign_out();

-- ---------- Whoever is of no firm ----------

select tests.sign_in(tests.id('nobody'));
select is(api.radar_states(), null, 'whoever is of no firm reads nothing');
select tests.sign_out();

select * from finish();
