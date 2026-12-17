-- One rule for a lead (docs/PLANO.md F12; MK-A13, MK-A16), with two firms: the Hoje's new leads, the Funil's month (its
-- top, its origins and how far its leads reached) and Resultados count the same cards of the Funil, those opened in the
-- span in an area of the firm's own or of a module it has (private.funnel_leads); by channel too, the site its own and
-- an agency read as a referral by Resultados with no area chosen; a card of another month, of a module the firm no
-- longer has, or of firm B never.
select plan(12);

select set_config('tests.today', ((now() at time zone 'America/Sao_Paulo')::date)::text, true);
select set_config('tests.lm', (date_trunc('month', current_setting('tests.today')::date) - interval '1 month')::date::text,
  true);
select set_config('tests.from', private.brasilia_start(current_setting('tests.lm')::date)::text, true);
select set_config('tests.to', private.brasilia_start((current_setting('tests.lm')::date + interval '1 month')::date)::text,
  true);
select tests.two_firms();

insert into core.firm_areas (org_id, law_area, name, source) values
  (tests.id('firm_a'), 'familia', 'Família', 'person'), (tests.id('firm_a'), 'trabalhista', 'Trabalhista', 'person'),
  (tests.id('firm_b'), 'familia', 'Família', 'person');
select tests.keep('fam', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'familia'));
select tests.keep('trab', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'trabalhista'));
select tests.keep('fam_b', (select id from core.firm_areas where org_id = tests.id('firm_b')));
insert into core.firm_modules (org_id, module_key) values (tests.id('firm_a'), 'passageiro');
select tests.keep('pax', (select id from core.firm_areas where org_id = tests.id('firm_a') and law_area = 'passageiro'));
select private.funnel_stages_ensure(x) from unnest(array[tests.id('fam'), tests.id('trab'), tests.id('fam_b')]) x;
-- A module's board comes with the module (F13): here its area has the first stage, as it will.
insert into mkt.funnel_stages (org_id, area_id, key, name, position)
values (tests.id('firm_a'), tests.id('pax'), 'novo_contato', 'Novo contato', 10);

select tests.sign_in(tests.id('person_a'));
select api.fin_open_books((current_setting('tests.lm')::date - interval '2 months')::date);
select tests.sign_out();

-- Last month: three cards in Família (an ad, a referral, the site), three in Trabalhista (the direct search, an ad, a
-- client who came back) and two in the module's area (an agency, an ad). Around them: one the month before and one of
-- this month in Família, and one of firm B last month.
insert into mkt.funnel_cards (org_id, area_id, opened_at, created_at, stage_id, furthest_stage_id, rule_version, origin)
select tests.id(v.firm), tests.id(v.area), v.at, v.at, s.id, s.id, 'funil-v1', v.origin
from (values
  ('firm_a', 'fam', private.brasilia_start(current_setting('tests.lm')::date + 2), 'ads'),
  ('firm_a', 'fam', private.brasilia_start(current_setting('tests.lm')::date + 3), 'referral'),
  ('firm_a', 'fam', private.brasilia_start(current_setting('tests.lm')::date + 4), 'site'),
  ('firm_a', 'trab', private.brasilia_start(current_setting('tests.lm')::date + 5), 'organic'),
  ('firm_a', 'trab', private.brasilia_start(current_setting('tests.lm')::date + 6), 'ads'),
  ('firm_a', 'trab', private.brasilia_start(current_setting('tests.lm')::date + 7), 'returning_client'),
  ('firm_a', 'pax', private.brasilia_start(current_setting('tests.lm')::date + 8), 'agency'),
  ('firm_a', 'pax', private.brasilia_start(current_setting('tests.lm')::date + 9), 'ads'),
  ('firm_a', 'fam', private.brasilia_start(current_setting('tests.lm')::date - 3), 'ads'),
  ('firm_a', 'fam', private.brasilia_start(date_trunc('month', current_setting('tests.today')::date)::date), 'ads'),
  ('firm_b', 'fam_b', private.brasilia_start(current_setting('tests.lm')::date + 2), 'ads')
) v (firm, area, at, origin)
join mkt.funnel_stages s on s.area_id = tests.id(v.area) and s.key = 'novo_contato';

select tests.sign_in(tests.id('person_a'));

-- ---------- The same count ----------

select is((api.home_numbers(current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz)
           -> 'now' ->> 'leads')::int, 8,
  'the Hoje counts the cards of the Funil opened in the span, in every area the firm has');
select is((api.marketing_results(1) -> 'totals' ->> 'leads')::int, 8, 'Resultados counts the same leads');
select is((select sum((o ->> 'leads')::int)::int
           from unnest(array[tests.id('fam'), tests.id('trab'), tests.id('pax')]) a,
                jsonb_array_elements(api.funnel_board(a, current_setting('tests.lm')::date) -> 'origins') o), 8,
  'and so do the origins of the month of the Funil''s boards, all together');
select is((select array_agg((api.funnel_board(a, current_setting('tests.lm')::date) -> 'numbers' ->> 'leads')::int
                            order by o)
           from unnest(array[tests.id('fam'), tests.id('trab'), tests.id('pax')]) with ordinality u (a, o)),
  array[3, 3, 2], 'each board''s top says its area''s leads of the month');
select is((select array_agg((api.funnel_reach(a, current_setting('tests.lm')::date) ->> 'leads')::int order by o)
           from unnest(array[tests.id('fam'), tests.id('trab'), tests.id('pax')]) with ordinality u (a, o)),
  array[3, 3, 2], 'and how far the month''s leads reached counts the same ones');

-- ---------- By channel ----------

select is((select jsonb_object_agg(c ->> 'key', (c ->> 'leads')::int)
           from jsonb_array_elements(api.marketing_results(1) -> 'channels') c where (c ->> 'leads')::int > 0),
          (select jsonb_object_agg(k, n) from (
             select case when o ->> 'origin' = 'agency' then 'referral' else o ->> 'origin' end as k,
                    sum((o ->> 'leads')::int)::int as n
             from unnest(array[tests.id('fam'), tests.id('trab'), tests.id('pax')]) a,
                  jsonb_array_elements(api.funnel_board(a, current_setting('tests.lm')::date) -> 'origins') o
             group by 1) x),
  'Resultados and the Funil count the same leads by channel, an agency as a referral with no area chosen');
select is((select (c ->> 'leads')::int from jsonb_array_elements(api.marketing_results(1) -> 'channels') c
           where c ->> 'key' = 'site'), 1, 'the firm''s site is a channel of its own');
select is((select (c ->> 'leads')::int
           from jsonb_array_elements(api.marketing_results(1, tests.id('pax')) -> 'channels') c
           where c ->> 'key' = 'agency'), 1, 'in the module''s area the agency is a channel of its own');

-- ---------- A module the firm no longer has ----------

select tests.sign_out();
delete from core.firm_modules where org_id = tests.id('firm_a') and module_key = 'passageiro';
select tests.sign_in(tests.id('person_a'));
select is((api.home_numbers(current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz)
           -> 'now' ->> 'leads')::int, 6, 'the leads of a module the firm no longer has leave the Hoje');
select is((api.marketing_results(1) -> 'totals' ->> 'leads')::int, 6, 'and Resultados');
select tests.sign_out();

-- ---------- Firm B ----------

select tests.sign_in(tests.id('person_b'));
select is((api.home_numbers(current_setting('tests.from')::timestamptz, current_setting('tests.to')::timestamptz)
           -> 'now' ->> 'leads')::int, 1, 'firm B counts only its own lead');
select is((select sum((o ->> 'leads')::int)::int
           from jsonb_array_elements(api.funnel_board(tests.id('fam'), current_setting('tests.lm')::date) -> 'origins') o),
          1, 'and an area of firm A named to its Funil reads its own board');
select tests.sign_out();

select * from finish();
