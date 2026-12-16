-- The comarcas of the state courts (D54, 2026-12-15; parity TB-002): each court's municipalities under its comarcas, read
-- from the court's own sources, every municipality in one comarca only, every comarca with its civil court and its
-- small-claims court, and nothing said confirmed before a person did. One count per court seeded.
select plan(19);

select results_eq($$ select court, count(*)::int, count(distinct comarca)::int from ref.comarcas group by court order by court $$,
  $$ values ('TJAC', 22, 18), ('TJAL', 102, 54), ('TJAM', 62, 62), ('TJAP', 17, 13), ('TJBA', 417, 203),
            ('TJCE', 184, 105), ('TJDFT', 50, 1), ('TJES', 78, 67), ('TJGO', 246, 127), ('TJMA', 218, 112),
            ('TJMG', 853, 298), ('TJMS', 79, 55), ('TJMT', 142, 79), ('TJPA', 144, 115), ('TJPB', 223, 50),
            ('TJPE', 185, 131), ('TJPI', 224, 61), ('TJPR', 399, 143), ('TJRJ', 92, 81), ('TJRN', 167, 54),
            ('TJRO', 59, 24), ('TJRR', 15, 8), ('TJRS', 497, 165), ('TJSC', 295, 113), ('TJSE', 75, 40),
            ('TJSP', 645, 320), ('TJTO', 139, 36) $$,
  'each of the 27 state courts has its municipalities and comarcas');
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
select is((select name from ref.court_units where court = 'TJSC' and comarca = 'Biguaçu' and kind = 'juizado'),
  'Juizado Especial Cível da Comarca da Capital', 'a small claim of Biguaçu goes to the Capital''s small-claims courts');
select is((select name from ref.court_units where court = 'TJMT' and comarca = 'Jaciara' and kind = 'juizado'),
  'Núcleo de Justiça 4.0 dos Juizados Especiais', 'a small claim of Jaciara goes to the statewide unit of Mato Grosso');
select is((select name from ref.court_units where court = 'TJMT' and comarca = 'Sinop' and kind = 'juizado'),
  'Juizado Especial Cível da Comarca de Sinop', 'and one of Sinop stays in its own small-claims court');
select is((select comarca from ref.comarcas where court = 'TJDFT' and municipality = 'Taguatinga'), 'Brasília',
  'a client of the Distrito Federal who writes their região administrativa as the city is in Brasília');
select is((select forum from ref.forum_areas where court = 'TJDFT' and kind = 'juizado' and district = 'Ceilândia'), 'Ceilândia',
  'and their região administrativa leads to its circunscrição');
select is((select name from ref.court_units where court = 'TJPE' and comarca = 'Moreno' and kind = 'juizado'),
  'Juizado Especial Cível e das Relações de Consumo da Comarca de Jaboatão dos Guararapes',
  'a small claim of Moreno goes to the small-claims court of its circumscription''s seat');
select is((select name from ref.court_units where court = 'TJES' and comarca = 'São Gabriel da Palha' and kind = 'juizado'),
  'Vara Única da Comarca de São Domingos do Norte', 'a small claim of São Gabriel da Palha goes to São Domingos do Norte');
select is((select name from ref.court_units where court = 'TJPB' and comarca = 'Cabedelo' and kind = 'juizado'),
  'Juizado Especial Cível da Capital e de Cabedelo', 'a small claim of Cabedelo goes to the Capital''s small-claims courts');
select is((select count(*)::int from ref.courts r
           where r.justice = 'estadual' and not exists (select 1 from ref.comarcas k where k.court = r.acronym)),
  0, 'no state court is left with no comarca');
select is((select name from ref.court_units where court = 'TJCE' and comarca = 'Aquiraz' and kind = 'juizado'),
  'Núcleo de Justiça 4.0 dos Juizados Especiais Adjuntos', 'a small claim of Aquiraz goes to the statewide unit of Ceará');
select is((select comarca from ref.comarcas where court = 'TJAP' and municipality = 'São Joaquim do Pacuí'), 'Ferreira Gomes',
  'a district of Macapá that is Ferreira Gomes''s leads there');
select is((select name from ref.court_units where court = 'TJMA' and comarca = 'São Luís' and kind = 'comum'),
  'Vara Cível do Termo Judiciário de São Luís da Comarca da Ilha de São Luís', 'São Luís is a termo of the Ilha''s comarca');
select is((select comarca from ref.comarcas where court = 'TJRO' and municipality = 'Espigão do Oeste'), 'Espigão D''Oeste',
  'the court''s spelling of a municipality leads to the same comarca as the IBGE''s');

select * from finish();
