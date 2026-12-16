-- The comarcas of the state courts (D54, 2026-12-15; parity TB-002): each court's municipalities under its comarcas, read
-- from the court's own sources, every municipality in one comarca only, every comarca with its civil court and its
-- small-claims court, and nothing said confirmed before a person did. One count per court seeded.
select plan(6);

select results_eq($$ select court, count(*)::int, count(distinct comarca)::int from ref.comarcas group by court order by court $$,
  $$ values ('TJBA', 417, 203), ('TJGO', 246, 127), ('TJMG', 853, 298), ('TJRJ', 92, 81), ('TJSP', 645, 320) $$, 'each seeded court has its municipalities and comarcas');
select is((select count(*)::int from ref.comarcas k
           where not exists (select 1 from ref.court_units u where u.court = k.court and u.comarca = k.comarca and u.kind = 'comum')
              or not exists (select 1 from ref.court_units u where u.court = k.court and u.comarca = k.comarca and u.kind = 'juizado')),
  0, 'every comarca has its civil court and its small-claims court');
select is((select count(*)::int from (select court, ibge_code from ref.comarcas where ibge_code is not null
                                      group by court, ibge_code having count(*) > 1) d),
  0, 'no municipality sits in two comarcas of a court');
select is((select count(*)::int from ref.comarcas where confirmed), 0, 'no comarca is said confirmed before a person did');
select is((select comarca from ref.comarcas where court = 'TJMG' and municipality = 'Cedro do Abaeté'), 'Abaeté',
  'a municipality with no court of its own sits in its neighbour''s comarca');
select is((select count(*)::int from ref.forum_areas f
           where not exists (select 1 from ref.comarcas k where k.court = f.court and k.comarca = f.comarca)),
  0, 'every forum by neighbourhood sits in a seeded comarca');

select * from finish();
