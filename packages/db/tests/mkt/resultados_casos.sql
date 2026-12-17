-- The numbers of the marketing open the list of /casos with their cut (marketing-6), with two firms: the cases closed
-- of Resultados, of the page and of each channel line (Indicação with the agency in, but in the module's area), and
-- the cases the Funil's column "Caso aberto" holds, each open a list of the size the number said, by the one rule of a
-- case closed (private.results_case_closed): never refused nor brought in, a test case left out by the cut, and a case
-- ended since still in the view of every case; another firm's cut lists only its own cases.
select plan(14);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select set_config('tests.lm', (date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date::text,
  true);
select set_config('tests.lm_end', (date_trunc('month', current_setting('tests.today')::date) - interval '1 day')::date::text,
  true);
select set_config('tests.tm', date_trunc('month', current_setting('tests.today')::date)::date::text, true);
select set_config('tests.tm_end',
  (date_trunc('month', current_setting('tests.today')::date) + interval '1 month' - interval '1 day')::date::text, true);
select tests.two_firms();

insert into core.firm_areas (org_id, law_area, name, source)
values (tests.id('firm_a'), 'familia', 'Família', 'person') returning tests.keep('familia', id);
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select tests.keep('pax', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro'));
select private.funnel_stages_ensure(tests.id('familia'));
select tests.keep('novo', (select id from mkt.funnel_stages where area_id = tests.id('familia') and key = 'novo_contato'));
select tests.sign_in(tests.id('person_a'));
select api.fin_open_books((current_setting('tests.lm')::date - interval '2 months')::date);
select tests.sign_out();

-- Last month: 1 a card of an ad became it; 2 opened from an ad; 3 refused; 4 brought by the DJEN; 5 of an agency in the
-- module's area; 7 a test; 8 from an ad, ended since; 9 opened by hand, with no channel. Case 6 the month before.
insert into cases.cases (org_id, number, area_id, origin, stage, opened_by, opened_at, is_test) values
  (tests.id('firm_a'), 1, tests.id('familia'), 'conversation', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 3), false),
  (tests.id('firm_a'), 2, tests.id('familia'), 'ads', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 4), false),
  (tests.id('firm_a'), 3, tests.id('familia'), 'hand', 'refused', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 5), false),
  (tests.id('firm_a'), 4, tests.id('familia'), 'djen', 'filed', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 6), false),
  (tests.id('firm_a'), 5, tests.id('pax'), 'agency', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 7), false),
  (tests.id('firm_a'), 6, tests.id('familia'), 'hand', 'documents', tests.id('person_a'),
   private.brasilia_start((current_setting('tests.lm')::date - interval '1 month')::date + 3), false),
  (tests.id('firm_a'), 7, tests.id('familia'), 'conversation', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 8), true),
  (tests.id('firm_a'), 8, tests.id('familia'), 'ads', 'closed', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 9), false),
  (tests.id('firm_a'), 9, tests.id('familia'), 'hand', 'documents', tests.id('person_a'),
   private.brasilia_start(current_setting('tests.lm')::date + 10), false),
  (tests.id('firm_b'), 1, null, 'ads', 'documents', tests.id('person_b'),
   private.brasilia_start(current_setting('tests.lm')::date + 3), false);
select tests.keep('c' || number || case when org_id = tests.id('firm_b') then 'b' else '' end, id) from cases.cases;

insert into mkt.funnel_cards (org_id, area_id, opened_at, created_at, stage_id, furthest_stage_id, rule_version, origin)
values (tests.id('firm_a'), tests.id('familia'), private.brasilia_start(current_setting('tests.lm')::date + 2),
        private.brasilia_start(current_setting('tests.lm')::date + 2), tests.id('novo'), tests.id('novo'), 'funil-v1',
        'ads')
returning tests.keep('card_won', id);
select private.funnel_card_ended(tests.id('card_won'), 'won', tests.id('c1'), null, null);

-- The cut the page's links give the list: the period's days, never a test case, and a line's channels.
create function pg_temp.closed(p_channels jsonb default null) returns jsonb language sql stable as $$
  select jsonb_build_object('real', true,
           'closed', jsonb_build_object('from', current_setting('tests.lm'), 'to', current_setting('tests.lm_end')))
         || case when p_channels is not null then jsonb_build_object('channels', p_channels) else '{}'::jsonb end
$$;
create function pg_temp.numbers(p_area uuid, p_cut jsonb) returns int[] language sql stable as $$
  select array_agg(number order by number) from api.cases_list('todos', p_area, null, null, 1, 100, p_cut)
$$;
grant execute on function pg_temp.closed(jsonb), pg_temp.numbers(uuid, jsonb) to authenticated;

select tests.sign_in(tests.id('person_a'));

-- ---------- The cases closed of the page ----------

select is((api.marketing_results(1, null) -> 'totals' ->> 'cases')::int, 5, 'Resultados counts five cases closed');
select is(pg_temp.numbers(null, pg_temp.closed()), array[1, 2, 5, 8, 9],
  'and its link lists those five: never refused, brought in nor a test, the one ended since among them');
select results_eq($$ select todos, abertos from api.cases_counts(null, null, pg_temp.closed()) $$,
  $$ values (5::bigint, 4::bigint) $$, 'the view of every case counts them all, the open ones only those still open');
select is((api.marketing_results(1, tests.id('familia')) -> 'totals' ->> 'cases')::int,
  cardinality(pg_temp.numbers(tests.id('familia'), pg_temp.closed())),
  'with an area chosen, the number and the list of that area agree');

-- ---------- The cases closed of each channel ----------

select is((select count(*)::int from jsonb_array_elements(api.marketing_results(1, null) -> 'channels') r
           where (r ->> 'cases')::int > 0),
  3, 'three channels closed a case');
select is((select count(*)::int from jsonb_array_elements(api.marketing_results(1, null) -> 'channels') r
           where (r ->> 'cases')::int <> coalesce(cardinality(pg_temp.numbers(null, pg_temp.closed(
                   case when r ->> 'key' = 'referral' then '["referral", "agency"]'::jsonb
                        else jsonb_build_array(r ->> 'key') end))), 0)),
  0, 'every channel''s line opens a list of the size it says');
select is(pg_temp.numbers(null, pg_temp.closed('["ads"]')), array[1, 2, 8],
  'the ad''s, the case a card of an ad became among them');
select is(pg_temp.numbers(null, pg_temp.closed('["referral", "agency"]')), array[5],
  'Indicação takes the agency in');
select is(pg_temp.numbers(null, pg_temp.closed('["none"]')), array[9], 'and "Sem origem" the case with no channel');
select is((select (r ->> 'cases')::int from jsonb_array_elements(api.marketing_results(1, tests.id('pax')) -> 'channels') r
           where r ->> 'key' = 'agency'),
  cardinality(pg_temp.numbers(tests.id('pax'), pg_temp.closed('["agency"]'))),
  'with the module''s area chosen, the agency''s own line and its list agree');

-- ---------- The Funil's column "Caso aberto" ----------

select is((api.funnel_board(tests.id('familia'), null) -> 'columns' ->> 'won')::int,
  cardinality(pg_temp.numbers(tests.id('familia'), jsonb_build_object('won', jsonb_build_object(
    'from', current_setting('tests.tm'), 'to', current_setting('tests.tm_end'))))),
  'the column and the list of the cases a card became this month agree');
select is(pg_temp.numbers(tests.id('familia'), jsonb_build_object('won', jsonb_build_object(
    'from', current_setting('tests.lm'), 'to', current_setting('tests.lm_end')))), null,
  'and no card became a case last month');
select tests.sign_out();

-- ---------- Another firm ----------

select tests.sign_in(tests.id('person_b'));
select is(pg_temp.numbers(null, pg_temp.closed()), array[1], 'another firm''s cut lists only its own case');
select is(pg_temp.numbers(tests.id('familia'), pg_temp.closed()), null, 'never firm A''s, even naming its area');
select tests.sign_out();

select * from finish();
